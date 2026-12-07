// @vitest-environment jsdom
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  countUnreadMessagesFromConversations,
  isFloatingChatVisiblePath,
  shouldPlayFloatingChatSound,
} from "@/lib/floating-chat";

let mockPathname = "/explore";
const mockNavigate = vi.fn();
let mockConversations: Array<{ id: string; unread_count: number }> = [];
const mockPlayChime = vi.fn();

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
    user: { id: "user-chat-1", email: "ada@ping.test" },
    profile: { id: "user-chat-1", username: "ada", display_name: "Ada", avatar_url: null },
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

function renderFloatingChat(queryClient?: QueryClient) {
  const qc =
    queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 0 } },
    });
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <NavOverlayProvider>
          <FloatingPingChat />
        </NavOverlayProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("Part 3 — Floating Ping Chat Launcher, Live Unread Sync & Docked/Mobile Panel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = "/explore";
    mockConversations = [
      { id: "c1", unread_count: 2 },
      { id: "c2", unread_count: 3 },
    ];
  });

  it("shows launcher ONLY on Explore (/ and /explore), Clips (/clips), and Profile (/@username), and hides on Inbox/Chat/Hubs/Signals/Auth", () => {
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

    // Rendered visibility check across Explore, Clips, Profile vs Inbox/Messages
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

  it("renders official PingMark logo, live backend unread indicator (never hardcoded), and syncs when unread count clears", async () => {
    mockPathname = "/explore";
    const { qc } = renderFloatingChat();

    const launcher = screen.getByTestId("floating-ping-chat-launcher");
    expect(launcher.querySelector('img[alt="Ping Chat"]')).toBeTruthy();
    expect(launcher).toHaveAttribute("data-floating-chat", "true");
    expect(launcher).toHaveAttribute("data-no-gesture", "true");

    // Live unread sum = 2 + 3 = 5 from backend query
    await waitFor(() => {
      expect(screen.getByTestId("floating-ping-chat-unread-badge")).toHaveTextContent("5");
    });
    expect(launcher).toHaveAttribute("aria-label", "Open Ping Chat (5 unread messages)");

    // Simulate Inbox marking all conversations read -> cache updates -> badge clears immediately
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

  it("opens existing MessagesWorkspace on click, expands to Inbox on desktop, and closes cleanly back to previous screen", async () => {
    mockPathname = "/@ada";
    renderFloatingChat();

    const launcher = screen.getByTestId("floating-ping-chat-launcher");
    fireEvent.click(launcher);

    // Panel opens with both mobile full-screen classes and desktop docked panel classes
    const panel = await screen.findByTestId("floating-ping-chat-panel");
    expect(panel.className).toContain("inset-0");
    expect(panel.className).toContain("env(safe-area-inset-bottom)");
    expect(panel.className).toContain("md:right-6");
    expect(panel.className).toContain("md:bottom-6");

    // Reuses existing MessagesWorkspace in floatingMode (no duplicate messaging tables/services)
    const workspace = screen.getByTestId("reused-messages-workspace");
    expect(workspace).toHaveAttribute("data-floating-mode", "true");
    expect(screen.getByText("Existing Conversation History Preserved")).toBeInTheDocument();

    // Selecting a conversation stays on previous screen without navigating away
    fireEvent.click(screen.getByRole("button", { name: "Select Conv 99" }));
    expect(mockNavigate).not.toHaveBeenCalled();

    // Closing returns user cleanly to previous screen (launcher reappears, no route loss)
    fireEvent.click(screen.getByTestId("floating-chat-close"));
    await waitFor(() => {
      expect(screen.queryByTestId("floating-ping-chat-panel")).toBeNull();
      expect(screen.getByTestId("floating-ping-chat-launcher")).toBeInTheDocument();
    });
    expect(mockNavigate).not.toHaveBeenCalled();

    // Re-open and test "Full Inbox" expand action navigates cleanly to /inbox preserving conversationId
    fireEvent.click(screen.getByTestId("floating-ping-chat-launcher"));
    await screen.findByTestId("floating-ping-chat-panel");
    fireEvent.click(screen.getByRole("button", { name: "Select Conv 99" }));
    fireEvent.click(screen.getByTestId("floating-chat-expand-inbox"));
    expect(mockNavigate).toHaveBeenCalledWith({
      to: "/inbox",
      search: { conversationId: "conv-99" },
    });
  });

  it("closes via Escape key and strictly gates optional notification sound on user interaction, mute, and preferences", async () => {
    mockPathname = "/clips";
    renderFloatingChat();

    fireEvent.click(screen.getByTestId("floating-ping-chat-launcher"));
    await screen.findByTestId("floating-ping-chat-panel");

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("floating-ping-chat-panel")).toBeNull();
    });

    // Sound gate rules: NEVER auto-plays without user gesture, or when muted/silent/disabled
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
        prevUnread: 0,
        nextUnread: 2,
        soundId: "silent",
        messagesNotificationsEnabled: true,
        userHasInteracted: true,
      }),
    ).toBe(false);

    expect(
      shouldPlayFloatingChatSound({
        prevUnread: 0,
        nextUnread: 2,
        soundId: "ping_chime",
        messagesNotificationsEnabled: false,
        userHasInteracted: true,
      }),
    ).toBe(false);

    expect(
      shouldPlayFloatingChatSound({
        prevUnread: 0,
        nextUnread: 2,
        soundId: "ping_chime",
        messagesNotificationsEnabled: true,
        userHasInteracted: true,
        isMuted: true,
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

    // Unread counter utility ignores invalid/negative counts safely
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
