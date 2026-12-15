// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  FLOATING_CHAT_POSITION_KEY,
  countUnreadMessagesFromConversations,
  getFloatingDismissTargetGeometry,
  getFloatingPingStateStorageKey,
  isFloatingChatVisiblePath,
  isLauncherOverDismissTarget,
  readFloatingPingLifecycleState,
  readStoredFloatingLauncherPosition,
  recordFloatingPingChatEngagement,
  shouldPlayFloatingChatSound,
  transitionFloatingPingState,
  writeFloatingPingLifecycleState,
} from "@/lib/floating-chat";

let mockPathname = "/explore";
const mockNavigate = vi.fn();
let mockConversations: Array<{ id: string; unread_count: number }> = [];
const mockPlayChime = vi.fn();
let mockAuthUser: { id: string; email: string } | null = {
  id: "user-chat-1",
  email: "ada@ping.test",
};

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
    Link: ({ children, to, className, onClick }: any) => (
      <a href={typeof to === "string" ? to : "#"} className={className} onClick={onClick}>
        {children}
      </a>
    ),
  };
});

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: mockAuthUser,
    profile: mockAuthUser
      ? { id: mockAuthUser.id, username: "ada", display_name: "Ada", avatar_url: null }
      : null,
    ready: true,
    loading: false,
  }),
}));

vi.mock("@/lib/native", () => ({
  isNative: false,
  useKeyboardOpen: () => false,
}));

vi.mock("@/lib/draft-store", () => ({
  useFocusedWorkspace: () => false,
}));

vi.mock("@/lib/messages", () => ({
  userConversationsQuery: (userId?: string) => ({
    queryKey: ["conversations", userId],
    queryFn: async () => mockConversations,
  }),
}));

vi.mock("@/lib/push-notifications", () => ({
  readStoredNotificationSound: () => "ping_chime",
  playChimePreview: (...args: unknown[]) => mockPlayChime(...args),
}));

vi.mock("@/components/messages/MessagesWorkspace", () => ({
  MessagesWorkspace: ({
    floatingMode,
    embeddedInInbox,
    onActiveConversationChange,
  }: {
    floatingMode?: boolean;
    embeddedInInbox?: boolean;
    onActiveConversationChange?: (id: string | undefined) => void;
  }) => (
    <div
      data-testid="reused-messages-workspace"
      data-floating-mode={String(Boolean(floatingMode))}
      data-embedded={String(Boolean(embeddedInInbox))}
    >
      <span>Existing Conversation History Preserved</span>
      <button type="button" onClick={() => onActiveConversationChange?.("conv-99")}>
        Select Conv 99
      </button>
    </div>
  ),
}));

import { NavOverlayProvider } from "@/lib/nav-overlay";
import { FloatingPingChat } from "@/components/chat/FloatingPingChat";

if (typeof globalThis.PointerEvent === "undefined") {
  class JsdomPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? "mouse";
    }
  }
  (globalThis as unknown as { PointerEvent: typeof JsdomPointerEvent }).PointerEvent =
    JsdomPointerEvent;
}

function setViewportSize(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: height,
  });
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    writable: true,
    value: {
      width,
      height,
      offsetTop: 0,
      offsetLeft: 0,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  });
}

function renderFloatingChat(queryClient?: QueryClient) {
  const qc =
    queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 0 } },
    });
  const ui = (
    <QueryClientProvider client={qc}>
      <NavOverlayProvider>
        <FloatingPingChat />
      </NavOverlayProvider>
    </QueryClientProvider>
  );
  const result = render(ui);
  return {
    qc,
    ...result,
    rerenderFloatingChat: () =>
      result.rerender(
        <QueryClientProvider client={qc}>
          <NavOverlayProvider>
            <FloatingPingChat />
          </NavOverlayProvider>
        </QueryClientProvider>,
      ),
  };
}

describe("Part 3 — Floating Ping Chat Contextual Lifecycle, Center-X Dismissal & Docked/Mobile Panel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setViewportSize(1440, 900);
    mockAuthUser = { id: "user-chat-1", email: "ada@ping.test" };
    mockPathname = "/explore";
    mockConversations = [
      { id: "c1", unread_count: 2 },
      { id: "c2", unread_count: 3 },
    ];
  });

  it("1. Pure 5-state machine transitions accurately across activation, visibility, dismissal, and Inbox rearming", () => {
    // Fresh sign-in stays never_activated on non-Inbox and passive Inbox visits
    expect(transitionFloatingPingState("never_activated", "LEAVE_INBOX")).toBe("never_activated");
    expect(transitionFloatingPingState("never_activated", "ENTER_INBOX")).toBe("never_activated");

    // Meaningful chat engagement inside Inbox activates -> exiting Inbox makes visible
    expect(transitionFloatingPingState("never_activated", "CHAT_ENGAGED")).toBe("engaged_in_inbox");
    expect(transitionFloatingPingState("engaged_in_inbox", "LEAVE_INBOX")).toBe("visible");

    // Dropping on X dismisses persistently across non-Inbox routes
    expect(transitionFloatingPingState("visible", "DISMISS")).toBe("dismissed");
    expect(transitionFloatingPingState("dismissed", "LEAVE_INBOX")).toBe("dismissed");

    // Re-entering Inbox rearms without permanently disabling, and exiting Inbox restores visibility
    expect(transitionFloatingPingState("dismissed", "ENTER_INBOX")).toBe("rearmed_in_inbox");
    expect(transitionFloatingPingState("rearmed_in_inbox", "LEAVE_INBOX")).toBe("visible");
  });

  it("2. Does NOT appear automatically on first sign-in or passive Inbox visit; appears only after Inbox chat engagement and exit", async () => {
    mockPathname = "/explore";
    const { rerenderFloatingChat } = renderFloatingChat();

    // Immediately after sign-in -> hidden
    expect(screen.queryByTestId("floating-ping-chat-launcher")).toBeNull();
    expect(readFloatingPingLifecycleState("user-chat-1")).toBe("never_activated");

    // Visiting Inbox passively without engaging with chat -> still hidden on exit
    mockPathname = "/inbox";
    rerenderFloatingChat();
    expect(screen.queryByTestId("floating-ping-chat-launcher")).toBeNull();

    mockPathname = "/explore";
    rerenderFloatingChat();
    expect(screen.queryByTestId("floating-ping-chat-launcher")).toBeNull();
    expect(readFloatingPingLifecycleState("user-chat-1")).toBe("never_activated");

    // User opens Inbox and meaningfully engages with chat -> stays hidden while inside Inbox
    mockPathname = "/inbox";
    rerenderFloatingChat();
    act(() => {
      recordFloatingPingChatEngagement("user-chat-1");
    });
    expect(readFloatingPingLifecycleState("user-chat-1")).toBe("engaged_in_inbox");
    expect(screen.queryByTestId("floating-ping-chat-launcher")).toBeNull();

    // User leaves Inbox -> Floating Ping appears!
    mockPathname = "/explore";
    rerenderFloatingChat();
    const launcher = await screen.findByTestId("floating-ping-chat-launcher");
    expect(launcher).toHaveAttribute("data-lifecycle-state", "visible");
    expect(readFloatingPingLifecycleState("user-chat-1")).toBe("visible");
  });

  it("3. Dragging reveals centered X target; dropping outside X repositions normally; dropping on X dismisses persistently across routes & reloads, and next Inbox visit + exit restores it", async () => {
    // Activate and place on /explore
    writeFloatingPingLifecycleState("user-chat-1", "visible");
    mockPathname = "/explore";
    const { rerenderFloatingChat, unmount } = renderFloatingChat();

    const launcher = await screen.findByTestId("floating-ping-chat-launcher");
    // Dismiss target is NOT shown until dragging begins
    expect(screen.queryByTestId("floating-ping-dismiss-target")).toBeNull();

    const initialLeft = Number.parseFloat(launcher.style.left);
    const initialTop = Number.parseFloat(launcher.style.top);

    // Drag outside X -> repositions normally and persists without dismissing
    fireEvent.pointerDown(launcher, { pointerId: 1, button: 0, pointerType: "mouse", clientX: initialLeft + 28, clientY: initialTop + 28 });
    fireEvent.pointerMove(launcher, { pointerId: 1, clientX: initialLeft - 60, clientY: initialTop - 40 });

    const targetDuringDrag = screen.getByTestId("floating-ping-dismiss-target");
    expect(targetDuringDrag).toHaveAttribute("data-active", "false");
    expect(targetDuringDrag).toHaveAttribute("data-center-x", "720");
    expect(targetDuringDrag).toHaveAttribute("data-center-y", "470");

    fireEvent.pointerUp(launcher, { pointerId: 1, clientX: initialLeft - 60, clientY: initialTop - 40 });
    expect(screen.queryByTestId("floating-ping-dismiss-target")).toBeNull();
    expect(screen.getByTestId("floating-ping-chat-launcher")).toBeInTheDocument();
    const savedPos = readStoredFloatingLauncherPosition({ width: 1440, height: 900 });
    expect(savedPos).not.toBeNull();
    expect(savedPos!.x).toBe(initialLeft - 88);

    // Now drag directly onto the center X dismissal target (720, 470)
    const movedLeft = Number.parseFloat(launcher.style.left);
    const movedTop = Number.parseFloat(launcher.style.top);
    const dxToCenter = 720 - (movedLeft + 28);
    const dyToCenter = 470 - (movedTop + 28);

    fireEvent.pointerDown(launcher, { pointerId: 2, button: 0, pointerType: "mouse", clientX: 200, clientY: 200 });
    fireEvent.pointerMove(launcher, { pointerId: 2, clientX: 200 + dxToCenter, clientY: 200 + dyToCenter });

    expect(screen.getByTestId("floating-ping-dismiss-target")).toHaveAttribute("data-active", "true");

    fireEvent.pointerUp(launcher, { pointerId: 2, clientX: 200 + dxToCenter, clientY: 200 + dyToCenter });

    // Dismissed cleanly and persisted in storage
    await waitFor(() => {
      expect(screen.queryByTestId("floating-ping-chat-launcher")).toBeNull();
    });
    expect(window.localStorage.getItem(getFloatingPingStateStorageKey("user-chat-1"))).toBe("dismissed");

    // Navigating across other routes does NOT resurrect it
    mockPathname = "/clips";
    rerenderFloatingChat();
    expect(screen.queryByTestId("floating-ping-chat-launcher")).toBeNull();

    // Simulated full page reload preserves dismissal
    unmount();
    mockPathname = "/@ada";
    const reloaded = renderFloatingChat();
    expect(screen.queryByTestId("floating-ping-chat-launcher")).toBeNull();
    expect(readFloatingPingLifecycleState("user-chat-1")).toBe("dismissed");

    // User enters Inbox again -> rearms (dismissal is never permanent)
    mockPathname = "/inbox";
    reloaded.rerenderFloatingChat();
    expect(readFloatingPingLifecycleState("user-chat-1")).toBe("rearmed_in_inbox");
    expect(screen.queryByTestId("floating-ping-chat-launcher")).toBeNull();

    // User exits Inbox -> Floating Ping reappears!
    mockPathname = "/explore";
    reloaded.rerenderFloatingChat();
    expect(await screen.findByTestId("floating-ping-chat-launcher")).toBeInTheDocument();
    expect(readFloatingPingLifecycleState("user-chat-1")).toBe("visible");
  });

  it("4. Positions center X dismissal target responsively at the actual center of usable viewport on desktop, tablet, mobile, and keyboard-visible states", () => {
    // Desktop 1440x900 (topSafe 64, bottomSafe 24 -> usable Y [64, 876], center Y = 470, NOT bottom-center ~820)
    const desktop = getFloatingDismissTargetGeometry({ width: 1440, height: 900 });
    expect(desktop.centerX).toBe(720);
    expect(desktop.centerY).toBe(470);
    expect(desktop.centerY).toBeLessThan(900 * 0.6);
    expect(desktop.size).toBe(76);

    // Tablet 820x1180 (topSafe 64, bottomSafe 24 -> usable Y [64, 1156], center Y = 610)
    const tablet = getFloatingDismissTargetGeometry({ width: 820, height: 1180 });
    expect(tablet.centerX).toBe(410);
    expect(tablet.centerY).toBe(610);
    expect(tablet.size).toBe(72);

    // Mobile 390x844 (topSafe 56, bottomSafe 80 -> usable Y [56, 764], center Y = 410)
    const mobile = getFloatingDismissTargetGeometry({ width: 390, height: 844 });
    expect(mobile.centerX).toBe(195);
    expect(mobile.centerY).toBe(410);
    expect(mobile.centerY).toBeLessThan(844 * 0.55);
    expect(mobile.size).toBe(64);

    // Mobile with safe-area notch + soft keyboard open (390x480, keyboardOpen=true, topSafe=90, bottomSafe=16)
    const mobileKeyboard = getFloatingDismissTargetGeometry({
      width: 390,
      height: 480,
      topSafeInset: 90,
      bottomSafeInset: 16,
      keyboardOpen: true,
    });
    expect(mobileKeyboard.centerX).toBe(195);
    expect(mobileKeyboard.centerY).toBe(277);

    // Hit detection checks overlap accurately
    expect(
      isLauncherOverDismissTarget(
        { x: mobile.centerX - 24, y: mobile.centerY - 24 },
        mobile,
        48,
      ),
    ).toBe(true);
    expect(isLauncherOverDismissTarget({ x: 20, y: 100 }, mobile, 48)).toBe(false);

    // Rendered DOM verification on mobile viewport (390x844)
    setViewportSize(390, 844);
    writeFloatingPingLifecycleState("user-chat-1", "visible");
    window.localStorage.removeItem(FLOATING_CHAT_POSITION_KEY);
    mockPathname = "/explore";
    renderFloatingChat();

    const launcher = screen.getByTestId("floating-ping-chat-launcher");
    const left = Number.parseFloat(launcher.style.left);
    const top = Number.parseFloat(launcher.style.top);
    fireEvent.pointerDown(launcher, { pointerId: 9, button: 0, pointerType: "touch", clientX: left + 24, clientY: top + 24 });
    fireEvent.pointerMove(launcher, { pointerId: 9, clientX: left + 24, clientY: top - 20 });

    const mobileTargetEl = screen.getByTestId("floating-ping-dismiss-target");
    expect(mobileTargetEl).toHaveAttribute("data-center-x", "195");
    expect(mobileTargetEl).toHaveAttribute("data-center-y", "410");
    expect(mobileTargetEl.style.left).toBe("163px");
    expect(mobileTargetEl.style.top).toBe("378px");
    expect(mobileTargetEl.className).toContain("pointer-events-none");
  });

  it("5. Shows launcher ONLY on Explore (/ and /explore), Clips (/clips), and Profile (/@username) when active, and hides on Inbox/Chat/Hubs/Signals/Auth", () => {
    for (const visiblePath of ["/", "/explore", "/clips", "/@ada", "/@founder_01"]) {
      expect(isFloatingChatVisiblePath(visiblePath), `${visiblePath} should show`).toBe(true);
    }

    for (const hiddenPath of [
      "/inbox",
      "/inbox/threads",
      "/messages",
      "/messages/123",
      "/hubs",
      "/hubs/builders",
      "/signals",
      "/signals/mit",
      "/login",
      "/signup",
      "/settings",
      "/balance",
    ]) {
      expect(isFloatingChatVisiblePath(hiddenPath), `${hiddenPath} should hide`).toBe(false);
    }

    writeFloatingPingLifecycleState("user-chat-1", "visible");

    for (const path of ["/explore", "/clips", "/@ada"]) {
      mockPathname = path;
      const { unmount } = renderFloatingChat();
      expect(screen.getByTestId("floating-ping-chat-launcher")).toBeInTheDocument();
      unmount();
    }

    for (const path of ["/inbox", "/messages"]) {
      mockPathname = path;
      const { unmount } = renderFloatingChat();
      expect(screen.queryByTestId("floating-ping-chat-launcher")).toBeNull();
      unmount();
    }
  });

  it("6. Renders official PingMark logo, live backend unread indicator (never hardcoded), and syncs when unread count clears", async () => {
    writeFloatingPingLifecycleState("user-chat-1", "visible");
    mockPathname = "/explore";
    const { qc } = renderFloatingChat();

    const launcher = screen.getByTestId("floating-ping-chat-launcher");
    expect(launcher.querySelector('img[alt="Ping Chat"]')).toBeTruthy();
    expect(launcher).toHaveAttribute("data-floating-chat", "true");
    expect(launcher).toHaveAttribute("data-no-gesture", "true");

    await waitFor(() => {
      expect(screen.getByTestId("floating-ping-chat-unread-badge")).toHaveTextContent("5");
    });
    expect(launcher).toHaveAttribute("aria-label", "Open Ping Chat (5 unread messages)");

    mockConversations = [
      { id: "c1", unread_count: 0 },
      { id: "c2", unread_count: 0 },
    ];
    qc.setQueryData(["conversations", "user-chat-1"], mockConversations);

    await waitFor(() => {
      expect(screen.queryByTestId("floating-ping-chat-unread-badge")).toBeNull();
    });
    expect(launcher).toHaveAttribute("aria-label", "Open Ping Chat");
  });

  it("7. Opens existing MessagesWorkspace on ordinary click, expands to Inbox on desktop, and closes cleanly via Escape or button", async () => {
    writeFloatingPingLifecycleState("user-chat-1", "visible");
    mockPathname = "/@ada";
    renderFloatingChat();

    const launcher = screen.getByTestId("floating-ping-chat-launcher");
    fireEvent.click(launcher);

    const panel = await screen.findByTestId("floating-ping-chat-panel");
    expect(panel.className).toContain("inset-0");
    expect(panel.className).toContain("env(safe-area-inset-bottom)");
    expect(panel.className).toContain("md:right-6");
    expect(panel.className).toContain("md:bottom-6");

    const workspace = screen.getByTestId("reused-messages-workspace");
    expect(workspace).toHaveAttribute("data-floating-mode", "true");
    expect(screen.getByText("Existing Conversation History Preserved")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Select Conv 99" }));
    expect(mockNavigate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("floating-chat-close"));
    await waitFor(() => {
      expect(screen.queryByTestId("floating-ping-chat-panel")).toBeNull();
      expect(screen.getByTestId("floating-ping-chat-launcher")).toBeInTheDocument();
    });
    expect(mockNavigate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("floating-ping-chat-launcher"));
    await screen.findByTestId("floating-ping-chat-panel");
    fireEvent.click(screen.getByRole("button", { name: "Select Conv 99" }));
    fireEvent.click(screen.getByTestId("floating-chat-expand-inbox"));
    expect(mockNavigate).toHaveBeenCalledWith({
      to: "/inbox",
      search: { conversationId: "conv-99" },
    });

    // Escape closes panel cleanly
    fireEvent.click(screen.getByTestId("floating-ping-chat-launcher"));
    await screen.findByTestId("floating-ping-chat-panel");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("floating-ping-chat-panel")).toBeNull();
    });

    // Sound gate & unread counter utilities remain strict
    expect(
      shouldPlayFloatingChatSound({
        prevUnread: 0,
        nextUnread: 2,
        soundId: "ping_chime",
        messagesNotificationsEnabled: true,
        userHasInteracted: false,
      }),
    ).toBe(false);
    expect(
      shouldPlayFloatingChatSound({
        prevUnread: 1,
        nextUnread: 3,
        soundId: "ping_chime",
        messagesNotificationsEnabled: true,
        userHasInteracted: true,
      }),
    ).toBe(true);
    expect(
      countUnreadMessagesFromConversations([
        { unread_count: 4 },
        { unread_count: -2 },
        { unread_count: 0 },
        { unread_count: 6 },
      ]),
    ).toBe(10);
  });
});
