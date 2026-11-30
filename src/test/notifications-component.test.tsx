import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notifications } from "@/components/notifications/Notifications";
import {
  PUSH_ALERT_HISTORY_KEY,
  PUSH_ALERT_SOUND_KEY,
  clearStoredPushAlerts,
  recordPushNotification,
  setNotificationSound,
  teardownNativePushListeners,
  type IncomingPushAlert,
} from "@/lib/push-notifications";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mockNavigate,
}));

function makeAlert(overrides: Partial<IncomingPushAlert> = {}): IncomingPushAlert {
  const kind = overrides.kind ?? "reply";
  return {
    id: overrides.id ?? "alert-1",
    title: overrides.title ?? "Ada replied to your Ping",
    body: overrides.body ?? "Great milestone on the Android build!",
    kind,
    category: overrides.category ?? (kind === "system" ? "system" : "social"),
    channelId: overrides.channelId ?? "ping_social",
    route: overrides.route === undefined ? "/p/ping-123" : overrides.route,
    source: overrides.source ?? "foreground",
    receivedAt: overrides.receivedAt ?? new Date(Date.now() - 120_000).toISOString(),
    data: overrides.data ?? {},
    read: overrides.read ?? false,
  };
}

describe("Notifications component (previous push notifications list)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    window.localStorage.clear();
    await teardownNativePushListeners();
    await clearStoredPushAlerts();
    await setNotificationSound("ping_chime");
  });

  afterEach(() => {
    cleanup();
  });

  it("renders empty state when no previous push notifications exist in storage", () => {
    render(<Notifications />);
    expect(screen.getByTestId("push-notifications-empty")).toBeInTheDocument();
    expect(screen.getByText("No push alerts yet")).toBeInTheDocument();
  });

  it("hydrates previous push notifications from localStorage and filters by Unread, Social, System, and Promotional chips", () => {
    const stored: IncomingPushAlert[] = [
      makeAlert({
        id: "social-1",
        title: "New message from Victor",
        body: "Are we shipping v1.1 today?",
        kind: "message",
        category: "social",
        channelId: "ping_messages",
        route: "/inbox?conversation=conv-1",
        read: false,
      }),
      makeAlert({
        id: "promo-1",
        title: "Spotlight Creator Offer",
        body: "Promote your next Ping to 10x neighbors.",
        kind: "opportunity",
        category: "promotional",
        channelId: "ping_hubs_signals",
        route: "/signals",
        read: false,
      }),
      makeAlert({
        id: "sys-1",
        title: "Account Security Notice",
        body: "New Android login confirmed.",
        kind: "system",
        category: "system",
        channelId: "ping_general",
        route: "/settings",
        read: true,
      }),
    ];
    window.localStorage.setItem(PUSH_ALERT_HISTORY_KEY, JSON.stringify(stored));

    render(<Notifications />);

    expect(screen.getByText("New message from Victor")).toBeInTheDocument();
    expect(screen.getByText("Spotlight Creator Offer")).toBeInTheDocument();
    expect(screen.getByText("Account Security Notice")).toBeInTheDocument();
    expect(screen.getByTestId("push-alert-category-social-1")).toHaveTextContent("Social");
    expect(screen.getByTestId("push-alert-category-promo-1")).toHaveTextContent("Promotional");
    expect(screen.getByTestId("push-alert-category-sys-1")).toHaveTextContent("System");
    expect(screen.getByTestId("push-notifications-unread-count")).toHaveTextContent("2 unread");

    // Filter to Social
    fireEvent.click(screen.getByTestId("push-filter-chip-social"));
    expect(screen.getByText("New message from Victor")).toBeInTheDocument();
    expect(screen.queryByText("Spotlight Creator Offer")).not.toBeInTheDocument();
    expect(screen.queryByText("Account Security Notice")).not.toBeInTheDocument();

    // Filter to Promotional
    fireEvent.click(screen.getByTestId("push-filter-chip-promotional"));
    expect(screen.getByText("Spotlight Creator Offer")).toBeInTheDocument();
    expect(screen.queryByText("New message from Victor")).not.toBeInTheDocument();
    expect(screen.queryByText("Account Security Notice")).not.toBeInTheDocument();

    // Filter to System
    fireEvent.click(screen.getByTestId("push-filter-chip-system"));
    expect(screen.getByText("Account Security Notice")).toBeInTheDocument();
    expect(screen.queryByText("New message from Victor")).not.toBeInTheDocument();
    expect(screen.queryByText("Spotlight Creator Offer")).not.toBeInTheDocument();

    // Filter to Unread
    fireEvent.click(screen.getByTestId("push-filter-chip-unread"));
    expect(screen.getByText("New message from Victor")).toBeInTheDocument();
    expect(screen.getByText("Spotlight Creator Offer")).toBeInTheDocument();
    expect(screen.queryByText("Account Security Notice")).not.toBeInTheDocument();

    // Back to All
    fireEvent.click(screen.getByTestId("push-filter-chip-all"));
    expect(screen.getByText("Account Security Notice")).toBeInTheDocument();
  });

  it("marks alerts read on click, updates visual indicators, navigates, and persists state to localStorage", () => {
    const onNavigate = vi.fn();
    recordPushNotification(
      {
        id: "ping-reply-1",
        title: "Ada commented on your Ping",
        body: "Check out this idea",
        data: { type: "reply", ping_id: "ping-42" },
      },
      "foreground",
    );

    render(<Notifications onNavigate={onNavigate} />);

    const item = screen.getByTestId("push-alert-item-ping-reply-1");
    expect(item).toHaveAttribute("data-read", "false");
    expect(screen.getByTestId("push-alert-unread-dot-ping-reply-1")).toBeInTheDocument();
    expect(screen.queryByTestId("push-alert-read-label-ping-reply-1")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("push-alert-trigger-ping-reply-1"));

    expect(item).toHaveAttribute("data-read", "true");
    expect(screen.queryByTestId("push-alert-unread-dot-ping-reply-1")).not.toBeInTheDocument();
    expect(screen.getByTestId("push-alert-read-label-ping-reply-1")).toHaveTextContent("Read");
    expect(mockNavigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/p/ping-42" }));
    expect(onNavigate).toHaveBeenCalledTimes(1);

    const persisted = JSON.parse(
      window.localStorage.getItem(PUSH_ALERT_HISTORY_KEY) ?? "[]",
    ) as IncomingPushAlert[];
    expect(persisted[0]?.read).toBe(true);
  });

  it("updates local read status and removes unread dot when clicking an initialAlerts item", () => {
    render(
      <Notifications
        initialAlerts={[
          makeAlert({ id: "init-unread", title: "Local Unread Alert", route: null, read: false }),
          makeAlert({ id: "init-read", title: "Already Read Alert", route: null, read: true }),
        ]}
      />,
    );

    const unreadItem = screen.getByTestId("push-alert-item-init-unread");
    const readItem = screen.getByTestId("push-alert-item-init-read");
    expect(unreadItem).toHaveAttribute("data-read", "false");
    expect(readItem).toHaveAttribute("data-read", "true");
    expect(screen.getByTestId("push-alert-unread-dot-init-unread")).toBeInTheDocument();
    expect(screen.getByTestId("push-notifications-unread-count")).toHaveTextContent("1 unread");

    fireEvent.click(screen.getByTestId("push-alert-trigger-init-unread"));

    expect(unreadItem).toHaveAttribute("data-read", "true");
    expect(screen.queryByTestId("push-alert-unread-dot-init-unread")).not.toBeInTheDocument();
    expect(screen.getByTestId("push-alert-read-label-init-unread")).toHaveTextContent("Read");
    expect(screen.queryByTestId("push-notifications-unread-count")).not.toBeInTheDocument();
  });

  it("supports removing individual alerts, marking all read, and clicking Clear All to wipe history", async () => {
    recordPushNotification(
      { id: "a1", title: "Alert One", body: "Body one", data: { type: "message" } },
      "foreground",
    );
    recordPushNotification(
      { id: "a2", title: "Alert Two", body: "Body two", data: { type: "follow" } },
      "foreground",
    );

    render(<Notifications />);
    expect(screen.getByTestId("push-notifications-unread-count")).toHaveTextContent("2 unread");

    fireEvent.click(screen.getByRole("button", { name: /Mark all read/i }));
    expect(screen.queryByTestId("push-notifications-unread-count")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: 'Remove notification "Alert One"' }));
    expect(screen.queryByText("Alert One")).not.toBeInTheDocument();
    expect(screen.getByText("Alert Two")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Clear All/i }));
    expect(await screen.findByTestId("push-notifications-empty")).toBeInTheDocument();
    expect(window.localStorage.getItem(PUSH_ALERT_HISTORY_KEY)).toBeNull();
  });

  it("clears initialAlerts cleanly when Clear All is clicked", async () => {
    render(<Notifications initialAlerts={[makeAlert({ id: "init-1", title: "Initial Alert" })]} />);
    expect(screen.getByText("Initial Alert")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Clear All/i }));
    expect(await screen.findByTestId("push-notifications-empty")).toBeInTheDocument();
    expect(screen.queryByText("Initial Alert")).not.toBeInTheDocument();
  });

  it("displays relative timestamps in semantic <time> elements instead of raw ISO dates", () => {
    const now = Date.now();
    const justNowIso = new Date(now - 10_000).toISOString();
    const twoMinIso = new Date(now - 2 * 60_000).toISOString();
    const threeHoursIso = new Date(now - 3 * 3600_000).toISOString();
    const twoDaysIso = new Date(now - 2 * 86400_000).toISOString();

    render(
      <Notifications
        initialAlerts={[
          makeAlert({ id: "t-now", title: "Brand New", receivedAt: justNowIso }),
          makeAlert({ id: "t-min", title: "Recent Reply", receivedAt: twoMinIso }),
          makeAlert({ id: "t-hr", title: "Earlier Signal", receivedAt: threeHoursIso }),
          makeAlert({ id: "t-day", title: "Older Digest", receivedAt: twoDaysIso }),
        ]}
      />,
    );

    const timeNow = screen.getByTestId("push-alert-time-t-now");
    const timeMin = screen.getByTestId("push-alert-time-t-min");
    const timeHr = screen.getByTestId("push-alert-time-t-hr");
    const timeDay = screen.getByTestId("push-alert-time-t-day");

    expect(timeNow.tagName).toBe("TIME");
    expect(timeNow).toHaveAttribute("datetime", justNowIso);
    expect(timeNow).toHaveTextContent("Just now");

    expect(timeMin).toHaveAttribute("datetime", twoMinIso);
    expect(timeMin).toHaveTextContent("2 minutes ago");
    expect(timeMin.textContent).not.toContain("T");

    expect(timeHr).toHaveTextContent("3 hours ago");
    expect(timeDay).toHaveTextContent("2 days ago");
  });

  it("lets users select and persist a custom alert chime and disables preview when Silent", async () => {
    render(<Notifications />);

    const select = screen.getByTestId("push-sound-select") as HTMLSelectElement;
    const previewBtn = screen.getByTestId("push-sound-preview-btn") as HTMLButtonElement;

    expect(select.value).toBe("ping_chime");
    expect(previewBtn.disabled).toBe(false);

    fireEvent.change(select, { target: { value: "signal_bell" } });
    expect(select.value).toBe("signal_bell");
    expect(window.localStorage.getItem(PUSH_ALERT_SOUND_KEY)).toBe("signal_bell");

    fireEvent.click(previewBtn);
    expect(previewBtn).toBeInTheDocument();

    fireEvent.change(select, { target: { value: "silent" } });
    expect(select.value).toBe("silent");
    expect(window.localStorage.getItem(PUSH_ALERT_SOUND_KEY)).toBe("silent");
    expect(previewBtn.disabled).toBe(true);
  });

  it("reveals Delete action on partial left swipe, prevents accidental open, and deletes on tap", async () => {
    vi.useFakeTimers();
    try {
      recordPushNotification(
        {
          id: "swipe-reveal-1",
          title: "Swipe Reveal Alert",
          body: "Slide left to reveal delete",
          data: { type: "message", conversation_id: "conv-99" },
        },
        "foreground",
      );
      recordPushNotification(
        {
          id: "swipe-keep-2",
          title: "Keep Me Alert",
          body: "Should stay in list",
          data: { type: "system" },
        },
        "foreground",
      );

      render(<Notifications />);

      const item = screen.getByTestId("push-alert-item-swipe-reveal-1");
      const surface = screen.getByTestId("push-alert-swipe-surface-swipe-reveal-1");

      // Partial left touch swipe (-72px over 200ms) reveals the Delete button without deleting immediately
      fireEvent.touchStart(surface, { touches: [{ clientX: 260, clientY: 20 }] });
      await vi.advanceTimersByTimeAsync(200);
      fireEvent.touchMove(surface, { touches: [{ clientX: 188, clientY: 22 }] });
      fireEvent.touchEnd(surface);

      expect(item).toHaveAttribute("data-swipe-state", "revealed");
      expect(item).toHaveAttribute("data-read", "false");
      expect(mockNavigate).not.toHaveBeenCalled();

      // Swiping a second item automatically resets the first revealed item
      const secondItem = screen.getByTestId("push-alert-item-swipe-keep-2");
      const secondSurface = screen.getByTestId("push-alert-swipe-surface-swipe-keep-2");
      fireEvent.touchStart(secondSurface, { touches: [{ clientX: 260, clientY: 20 }] });
      await vi.advanceTimersByTimeAsync(200);
      fireEvent.touchMove(secondSurface, { touches: [{ clientX: 190, clientY: 20 }] });
      fireEvent.touchEnd(secondSurface);

      expect(secondItem).toHaveAttribute("data-swipe-state", "revealed");
      expect(item).toHaveAttribute("data-swipe-state", "idle");

      // Tap revealed Delete button on second item
      fireEvent.click(screen.getByTestId("push-alert-swipe-delete-swipe-keep-2"));
      expect(secondItem).toHaveAttribute("data-swipe-state", "deleting");

      await vi.advanceTimersByTimeAsync(220);

      expect(screen.queryByTestId("push-alert-item-swipe-keep-2")).not.toBeInTheDocument();
      expect(screen.getByTestId("push-alert-item-swipe-reveal-1")).toBeInTheDocument();

      const persisted = JSON.parse(
        window.localStorage.getItem(PUSH_ALERT_HISTORY_KEY) ?? "[]",
      ) as IncomingPushAlert[];
      expect(persisted.map((a) => a.id)).toEqual(["swipe-reveal-1"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("commits immediate deletion on a full left swipe and ignores vertical scroll gestures", async () => {
    vi.useFakeTimers();
    try {
      recordPushNotification(
        {
          id: "swipe-full-1",
          title: "Full Swipe Alert",
          body: "Slide far left to delete immediately",
          data: { type: "reply" },
        },
        "foreground",
      );

      render(<Notifications />);

      const item = screen.getByTestId("push-alert-item-swipe-full-1");
      const surface = screen.getByTestId("push-alert-swipe-surface-swipe-full-1");

      // Vertical scroll drag should NOT engage swipe
      fireEvent.touchStart(surface, { touches: [{ clientX: 200, clientY: 100 }] });
      await vi.advanceTimersByTimeAsync(80);
      fireEvent.touchMove(surface, { touches: [{ clientX: 190, clientY: 160 }] });
      fireEvent.touchEnd(surface);
      expect(item).toHaveAttribute("data-swipe-state", "idle");

      // Deep horizontal left swipe (-170px) commits immediate delete
      fireEvent.touchStart(surface, { touches: [{ clientX: 280, clientY: 100 }] });
      await vi.advanceTimersByTimeAsync(120);
      fireEvent.touchMove(surface, { touches: [{ clientX: 110, clientY: 102 }] });
      fireEvent.touchEnd(surface);

      expect(item).toHaveAttribute("data-swipe-state", "deleting");

      await vi.advanceTimersByTimeAsync(220);

      expect(screen.queryByTestId("push-alert-item-swipe-full-1")).not.toBeInTheDocument();
      expect(screen.getByTestId("push-notifications-empty")).toBeInTheDocument();
      expect(window.localStorage.getItem(PUSH_ALERT_HISTORY_KEY)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("exports stored notification history as JSON and CSV files via header export buttons", () => {
    const createObjectURLSpy = vi.fn((_obj: Blob | MediaSource) => "blob:ping-export-test");
    const revokeObjectURLSpy = vi.fn();
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURLSpy;
    URL.revokeObjectURL = revokeObjectURLSpy;

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    try {
      render(
        <Notifications
          initialAlerts={[
            makeAlert({ id: "exp-ui-1", title: "Backup Me", body: "Hello, world!" }),
            makeAlert({ id: "exp-ui-2", title: "Second Alert", read: true }),
          ]}
        />,
      );

      const jsonBtn = screen.getByTestId("push-notifications-export-json");
      const csvBtn = screen.getByTestId("push-notifications-export-csv");
      expect(jsonBtn).toBeInTheDocument();
      expect(csvBtn).toBeInTheDocument();

      fireEvent.click(jsonBtn);
      fireEvent.click(csvBtn);

      expect(createObjectURLSpy).toHaveBeenCalledTimes(2);
      expect(clickSpy).toHaveBeenCalledTimes(2);

      const firstBlob = createObjectURLSpy.mock.calls[0]?.[0] as Blob;
      const secondBlob = createObjectURLSpy.mock.calls[1]?.[0] as Blob;
      expect(firstBlob.type).toContain("application/json");
      expect(secondBlob.type).toContain("text/csv");
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });
});
