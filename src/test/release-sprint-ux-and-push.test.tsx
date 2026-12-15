// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { applySecurityHeaders } from "@/server";
import {
  dispatchPushToUserTokens,
  getPushProviderReadiness,
  sanitizePushDeepLink,
  type StoredPushTokenRecord,
} from "@/lib/push-dispatch.server";
import { resolveNextInboxSection } from "@/components/inbox/InboxSectionTabs";
import {
  FLOATING_CHAT_POSITION_KEY,
  clampFloatingLauncherPosition,
  isDragGesture,
  readStoredFloatingLauncherPosition,
  writeStoredFloatingLauncherPosition,
} from "@/lib/floating-chat";
import { calculateDotTopupQuote } from "@/lib/payments/paystack";
import { parseMediaReference } from "@/lib/media-provider";
import {
  DEVICE_NOTIFICATION_MUTE_KEY,
  clearNonAuthLocalCache,
  setDeviceNotificationMuted,
} from "@/lib/device-privacy";
import { DevicePermissionsPrivacyCard } from "@/components/settings/DevicePermissionsPrivacyCard";
import { Notifications } from "@/components/notifications/Notifications";
import {
  clearStoredPushAlerts,
  recordPushNotification,
} from "@/lib/push-notifications";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, ...rest }: any) => <a {...rest}>{children}</a>,
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

describe("Ping Release Sprint — Security Headers, Push Dispatch & UX Flows", () => {
  beforeEach(async () => {
    localStorage.clear();
    await clearStoredPushAlerts();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("1. applySecurityHeaders attaches production headers while remaining iframe-safe (no X-Frame-Options: DENY)", () => {
    const req = new Request("https://justping.cv/app/explore");
    const res = applySecurityHeaders(
      new Response("<html><body>ok</body></html>", {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
      req,
    );

    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("Permissions-Policy")).toContain("geolocation=()");
    expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=");
    expect(res.headers.get("X-Frame-Options")).toBeNull();
  });

  it("2. sanitizePushDeepLink preserves internal Ping routes and blocks external phishing origins", () => {
    expect(sanitizePushDeepLink("/inbox?section=moments")).toBe("/inbox?section=moments");
    expect(sanitizePushDeepLink("https://justping.cv/app/inbox?section=hubs")).toBe(
      "/inbox?section=hubs",
    );
    expect(sanitizePushDeepLink("https://evil.example.com/phish")).toBe("/inbox");
    expect(sanitizePushDeepLink("//evil.example.com/phish")).toBe("/inbox");
    expect(sanitizePushDeepLink("javascript:alert(1)")).toBe("/inbox");
    expect(sanitizePushDeepLink("/inbox\r\nX-Injected: 1")).toBe("/inbox");
  });

  it("3. getPushProviderReadiness honestly reports operational: false and missing env keys when unconfigured", () => {
    const report = getPushProviderReadiness({});
    expect(report.operational).toBe(false);
    expect(report.providers.webpush.configured).toBe(false);
    expect(report.providers.webpush.missingEnv).toContain("VAPID_PUBLIC_KEY");
    expect(report.providers.fcm.configured).toBe(false);
    expect(report.providers.apns.configured).toBe(false);
  });

  it("4. dispatchPushToUserTokens reports skipped_unconfigured when provider credentials are missing", async () => {
    const tokens: StoredPushTokenRecord[] = [
      {
        id: "tok-1",
        user_id: "user-1",
        platform: "android",
        provider: "fcm",
        token: "fcm_token_abcdef1234567890",
        is_active: true,
      },
    ];
    const summary = await dispatchPushToUserTokens(
      {
        userId: "user-1",
        eventKey: "evt-1",
        kind: "message",
        title: "New message",
        body: "Hello from Ping",
        deepLink: "/inbox",
      },
      tokens,
      null,
      { env: {} },
    );
    expect(summary.operational).toBe(false);
    expect(summary.skippedUnconfigured).toBe(1);
    expect(summary.sent).toBe(0);
    expect(summary.results[0]?.status).toBe("skipped_unconfigured");
  });

  it("5. dispatchPushToUserTokens retries transient failures, deduplicates, and revokes invalid tokens", async () => {
    const tokens: StoredPushTokenRecord[] = [
      {
        id: "tok-retry",
        user_id: "user-1",
        platform: "android",
        provider: "fcm",
        token: "fcm_retry_token_1234567890",
        is_active: true,
      },
      {
        id: "tok-gone",
        user_id: "user-1",
        platform: "android",
        provider: "fcm",
        token: "fcm_gone_token_1234567890",
        is_active: true,
      },
    ];
    let retryCalls = 0;
    const recorded: string[] = [];
    const summary = await dispatchPushToUserTokens(
      {
        userId: "user-1",
        eventKey: "evt-retry-test",
        kind: "message",
        title: "Ping",
        body: "Body",
        deepLink: "https://evil.example/bad",
      },
      tokens,
      { messages: true },
      {
        env: {},
        sleepMs: async () => {},
        recordResult: async (entry) => {
          recorded.push(`${entry.tokenId}:${entry.status}`);
          return { tokenRevoked: entry.status === "invalid_token" };
        },
        senders: {
          fcm: async (tok) => {
            if (tok.id === "tok-retry") {
              retryCalls += 1;
              if (retryCalls === 1) {
                return { ok: false, retryable: true, errorCode: "503" };
              }
              return { ok: true, statusCode: 200 };
            }
            return { ok: false, invalidToken: true, errorCode: "UNREGISTERED" };
          },
        },
      },
    );

    expect(summary.deepLink).toBe("/inbox");
    expect(retryCalls).toBe(2);
    expect(summary.sent).toBe(1);
    expect(summary.revokedTokens).toBe(1);
    expect(recorded).toContain("tok-retry:sent");
    expect(recorded).toContain("tok-gone:invalid_token");

    // Deduplication check
    const deduped = await dispatchPushToUserTokens(
      {
        userId: "user-1",
        eventKey: "evt-retry-test",
        kind: "message",
        title: "Ping",
        body: "Body",
      },
      [tokens[0]!],
      { messages: true },
      {
        env: {},
        hasSentDedupeKey: async () => true,
      },
    );
    expect(deduped.deduplicated).toBe(1);
    expect(deduped.sent).toBe(0);
  });

  it("6. resolveNextInboxSection navigates horizontally across Chats -> Hubs -> Moments and ignores vertical scrolls", () => {
    expect(resolveNextInboxSection("chats", -90, 5)).toBe("hubs");
    expect(resolveNextInboxSection("hubs", -90, 5)).toBe("moments");
    expect(resolveNextInboxSection("moments", -90, 5)).toBeNull();
    expect(resolveNextInboxSection("moments", 90, 5)).toBe("hubs");
    expect(resolveNextInboxSection("hubs", 90, 5)).toBe("chats");
    expect(resolveNextInboxSection("chats", 90, 5)).toBeNull();
    // Vertical scroll dominates -> ignored
    expect(resolveNextInboxSection("chats", -80, 120)).toBeNull();
    // Short jitter -> ignored
    expect(resolveNextInboxSection("chats", -20, 0)).toBeNull();
  });

  it("7. clampFloatingLauncherPosition & isDragGesture keep launcher inside safe viewport bounds", () => {
    const mobileBounds = { width: 390, height: 844, launcherSize: 48 };
    const clampedTopLeft = clampFloatingLauncherPosition({ x: -100, y: -50 }, mobileBounds);
    expect(clampedTopLeft.x).toBeGreaterThanOrEqual(12);
    expect(clampedTopLeft.y).toBeGreaterThanOrEqual(68);

    const clampedBottomRight = clampFloatingLauncherPosition({ x: 999, y: 999 }, mobileBounds);
    expect(clampedBottomRight.x).toBeLessThanOrEqual(390 - 48 - 12);
    expect(clampedBottomRight.y).toBeLessThanOrEqual(844 - 48 - 84);

    expect(isDragGesture(2, 3)).toBe(false);
    expect(isDragGesture(12, 0)).toBe(true);
  });

  it("8. Floating launcher position persists to localStorage and re-clamps on smaller screens", () => {
    writeStoredFloatingLauncherPosition({ x: 1200, y: 800 });
    expect(localStorage.getItem(FLOATING_CHAT_POSITION_KEY)).toBeTruthy();

    const mobileRestored = readStoredFloatingLauncherPosition({
      width: 390,
      height: 844,
      launcherSize: 48,
    });
    expect(mobileRestored).not.toBeNull();
    expect(mobileRestored!.x).toBeLessThanOrEqual(390 - 48 - 12);
    expect(mobileRestored!.y).toBeLessThanOrEqual(844 - 48 - 84);
  });

  it("9. calculateDotTopupQuote enforces $0.03/DOT USD parity floor and preserves NGN rate", () => {
    const usdQuote = calculateDotTopupQuote(100, "USD");
    expect(usdQuote.unitPriceMinor).toBe(3);
    expect(usdQuote.totalFiatMinor).toBe(300);

    const ngnQuote = calculateDotTopupQuote(100, "NGN");
    expect(ngnQuote.unitPriceMinor).toBe(2500);
    expect(ngnQuote.totalFiatMinor).toBe(250000);
  });

  it("10. parseMediaReference recognizes private-clips references for both Supabase Storage and R2", () => {
    const sbRef = parseMediaReference("storage://private-clips/user-1/video.mp4");
    expect(sbRef.isPrivate).toBe(true);
    expect(sbRef.bucket).toBe("private-clips");

    const r2Ref = parseMediaReference("r2://private-clips/user-1/video.mp4");
    expect(r2Ref.isPrivate).toBe(true);
    expect(r2Ref.bucket).toBe("private-clips");

    const pubRef = parseMediaReference("https://cdn.example.com/public.mp4");
    expect(pubRef.isPrivate).toBe(false);
  });

  it("11. DevicePermissionsPrivacyCard passively inspects permissions and clearNonAuthLocalCache preserves auth keys", () => {
    localStorage.setItem("sb-project-auth-token", "keep-session");
    localStorage.setItem("ping:temp-draft", "clear-me");

    const cleared = clearNonAuthLocalCache();
    expect(cleared.removedKeys).toBeGreaterThanOrEqual(1);
    expect(cleared.preservedAuthKeys).toBeGreaterThanOrEqual(1);
    expect(localStorage.getItem("sb-project-auth-token")).toBe("keep-session");
    expect(localStorage.getItem("ping:temp-draft")).toBeNull();

    render(<DevicePermissionsPrivacyCard />);
    expect(screen.getByTestId("device-permissions-privacy-card")).toBeTruthy();

    const muteSwitch = screen.getByTestId("device-mute-override-switch");
    fireEvent.click(muteSwitch);
    expect(localStorage.getItem(DEVICE_NOTIFICATION_MUTE_KEY)).toBe("1");
  });

  it("12. Notifications component supports persistent Read All with auto-collapse callback and device mute override", () => {
    setDeviceNotificationMuted(false);
    recordPushNotification({
      id: "alert-1",
      title: "New Reply",
      body: "Someone replied to your Ping",
      data: { kind: "reply", route: "/inbox" },
    });

    const onAfterMarkAllRead = vi.fn();
    render(<Notifications onAfterMarkAllRead={onAfterMarkAllRead} />);

    const muteBtn = screen.getByTestId("push-device-mute-toggle");
    fireEvent.click(muteBtn);
    expect(localStorage.getItem(DEVICE_NOTIFICATION_MUTE_KEY)).toBe("1");

    const markAllBtn = screen.getByRole("button", { name: /Mark all read/i });
    fireEvent.click(markAllBtn);
    expect(onAfterMarkAllRead).toHaveBeenCalledTimes(1);
  });
});
