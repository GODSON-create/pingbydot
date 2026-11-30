import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toastMock = vi.fn();
const pushListeners = new Map<string, (payload: any) => void>();

function createPushMock(initialReceive: "prompt" | "granted" | "denied" = "prompt") {
  return {
    checkPermissions: vi.fn().mockResolvedValue({ receive: initialReceive }),
    requestPermissions: vi.fn().mockResolvedValue({ receive: "granted" }),
    register: vi.fn().mockImplementation(async () => {
      pushListeners.get("registration")?.({ value: "fcm_android_token_9876543210abcdef" });
    }),
    createChannel: vi.fn().mockResolvedValue(undefined),
    getDeliveredNotifications: vi.fn().mockResolvedValue({
      notifications: [
        {
          id: "delivered-1",
          title: "New Hub Event",
          body: "Builders Meetup starts in 15 minutes",
          data: { type: "event", hub_slug: "builders" },
        },
      ],
    }),
    removeDeliveredNotifications: vi.fn().mockResolvedValue(undefined),
    removeAllDeliveredNotifications: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn().mockImplementation(async (event: string, cb: (payload: any) => void) => {
      pushListeners.set(event, cb);
      return { remove: vi.fn().mockResolvedValue(undefined) };
    }),
  };
}

const localListeners = new Map<string, (payload: any) => void>();

function createHapticsMock() {
  return {
    vibrate: vi.fn().mockResolvedValue(undefined),
    notification: vi.fn().mockResolvedValue(undefined),
    impact: vi.fn().mockResolvedValue(undefined),
  };
}

function createLocalNotificationsMock() {
  return {
    checkPermissions: vi.fn().mockResolvedValue({ display: "granted" }),
    requestPermissions: vi.fn().mockResolvedValue({ display: "granted" }),
    createChannel: vi.fn().mockResolvedValue(undefined),
    schedule: vi.fn().mockResolvedValue({ notifications: [{ id: 1001 }] }),
    addListener: vi.fn().mockImplementation(async (event: string, cb: (payload: any) => void) => {
      localListeners.set(event, cb);
      return { remove: vi.fn().mockResolvedValue(undefined) };
    }),
  };
}

const root = process.cwd();
const readRepo = (rel: string) => fs.readFileSync(path.resolve(root, rel), "utf8");

describe("Capacitor Push Notifications Plugin & Android FCM Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pushListeners.clear();
    localListeners.clear();
    window.localStorage.clear();
    vi.resetModules();
  });

  it("configures Android Gradle, ProGuard, WAV chime assets, and Manifest FCM/Haptics/LocalNotifications metadata", () => {
    const appGradle = readRepo("android/app/build.gradle");
    expect(appGradle).toContain("com.google.gms.google-services");
    expect(appGradle).toContain("google-services.json");

    const capGradle = readRepo("android/app/capacitor.build.gradle");
    expect(capGradle).toContain("project(':capacitor-push-notifications')");
    expect(capGradle).toContain("project(':capacitor-haptics')");
    expect(capGradle).toContain("project(':capacitor-local-notifications')");

    const capConfig = readRepo("capacitor.config.ts");
    expect(capConfig).toContain("LocalNotifications:");
    expect(capConfig).toContain('sound: "ping_chime.wav"');

    for (const wav of ["ping_chime.wav", "dot_pulse.wav", "signal_bell.wav", "soft_drop.wav"]) {
      expect(fs.existsSync(path.resolve(root, "android/app/src/main/res/raw", wav))).toBe(true);
    }

    const manifest = readRepo("android/app/src/main/AndroidManifest.xml");
    expect(manifest).toContain("android.permission.POST_NOTIFICATIONS");
    expect(manifest).toContain("android.permission.VIBRATE");
    expect(manifest).toContain("com.google.firebase.messaging.default_notification_channel_id");
    expect(manifest).toContain('android:value="ping_general"');
    expect(manifest).toContain("com.google.firebase.messaging.default_notification_icon");
    expect(manifest).toContain("com.google.firebase.messaging.default_notification_color");

    const proguard = readRepo("android/app/proguard-rules.pro");
    expect(proguard).toContain("com.capacitorjs.plugins.pushnotifications.**");
    expect(proguard).toContain("com.capacitorjs.plugins.haptics.**");
    expect(proguard).toContain("com.capacitorjs.plugins.localnotifications.**");
  });

  it("creates Android notification channels, captures FCM token, vibrates and schedules custom chime on foreground alerts", async () => {
    const pushMock = createPushMock("prompt");
    const hapticsMock = createHapticsMock();
    const localMock = createLocalNotificationsMock();
    vi.doMock("sonner", () => ({ toast: toastMock }));
    vi.doMock("@capacitor/core", () => ({
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => "android",
      },
    }));
    vi.doMock("@capacitor/push-notifications", () => ({ PushNotifications: pushMock }));
    vi.doMock("@capacitor/haptics", () => ({
      Haptics: hapticsMock,
      NotificationType: { Success: "SUCCESS", Warning: "WARNING", Error: "ERROR" },
    }));
    vi.doMock("@capacitor/local-notifications", () => ({ LocalNotifications: localMock }));
    vi.doMock("@/integrations/supabase/client", () => ({
      supabase: {
        from: () => ({
          upsert: vi.fn().mockResolvedValue({ error: null }),
          delete: () => ({
            eq: () => ({ eq: vi.fn().mockResolvedValue({ error: null }) }),
          }),
        }),
      },
    }));

    const push = await import("@/lib/push-notifications");
    const navigate = vi.fn();
    const onAlertReceived = vi.fn();
    const onAlertTapped = vi.fn();

    const res = await push.enablePushNotifications({
      navigate,
      onAlertReceived,
      onAlertTapped,
      userId: "user-123",
    });

    expect(pushMock.requestPermissions).toHaveBeenCalledTimes(1);
    expect(pushMock.createChannel).toHaveBeenCalledTimes(push.ANDROID_PUSH_CHANNELS.length);
    expect(pushMock.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({ id: "ping_general" }),
    );
    expect(pushMock.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({ id: "ping_messages", importance: 5 }),
    );
    expect(pushMock.register).toHaveBeenCalledTimes(1);
    expect(res).toEqual({
      status: "granted",
      token: "fcm_android_token_9876543210abcdef",
      channelCount: 4,
    });
    expect(push.readStoredPushToken()).toBe("fcm_android_token_9876543210abcdef");

    // Select custom chime before incoming alert arrives
    await push.setNotificationSound("signal_bell");
    expect(localMock.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "ping_sound_signal_bell",
        sound: "signal_bell.wav",
      }),
    );

    // Foreground alert triggers Capacitor Haptics vibration + LocalNotifications custom sound + toast
    pushListeners.get("pushNotificationReceived")?.({
      id: "alert-dm-1",
      title: "New message from Ada",
      body: "Ready for launch?",
      data: { type: "message", conversation_id: "conv-55" },
    });

    await new Promise((r) => setTimeout(r, 15));

    expect(hapticsMock.vibrate).toHaveBeenCalledWith({ duration: 220 });
    expect(localMock.schedule).toHaveBeenCalledWith({
      notifications: [
        expect.objectContaining({
          title: "New message from Ada",
          body: "Ready for launch?",
          sound: "signal_bell.wav",
          channelId: "ping_sound_signal_bell",
          extra: expect.objectContaining({
            alertId: "alert-dm-1",
            route: "/inbox?conversation=conv-55",
            soundId: "signal_bell",
          }),
        }),
      ],
    });
    expect(onAlertReceived).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "alert-dm-1",
        kind: "message",
        channelId: "ping_messages",
        route: "/inbox?conversation=conv-55",
      }),
    );
    expect(toastMock).toHaveBeenCalledWith(
      "New message from Ada",
      expect.objectContaining({
        description: "Ready for launch?",
        action: expect.objectContaining({ label: "Open" }),
      }),
    );

    // Tapping a scheduled local notification routes via SPA navigate
    localListeners.get("localNotificationActionPerformed")?.({
      actionId: "tap",
      notification: {
        id: 1001,
        extra: { alertId: "alert-dm-1", route: "/inbox?conversation=conv-55" },
      },
    });
    expect(navigate).toHaveBeenCalledWith("/inbox?conversation=conv-55");

    // Tapping a push notification clears that delivered item and routes via SPA navigate
    const tappedNotification = {
      id: "alert-ping-9",
      title: "New reply on your Ping",
      data: { ping_id: "ping-900" },
    };
    pushListeners.get("pushNotificationActionPerformed")?.({
      actionId: "tap",
      notification: tappedNotification,
    });

    expect(onAlertTapped).toHaveBeenCalledWith(
      expect.objectContaining({ id: "alert-ping-9", route: "/p/ping-900" }),
    );
    expect(pushMock.removeDeliveredNotifications).toHaveBeenCalledWith({
      notifications: [tappedNotification],
    });
    expect(navigate).toHaveBeenCalledWith("/p/ping-900");

    // Clearing delivered alerts invokes Capacitor removeAllDeliveredNotifications
    await push.clearDeliveredPushNotifications();
    expect(pushMock.removeAllDeliveredNotifications).toHaveBeenCalledTimes(1);
  });

  it("skips haptic vibration and custom sound for muted notification categories and degrades gracefully on hardware failure", async () => {
    const pushMock = createPushMock("granted");
    const hapticsMock = createHapticsMock();
    const localMock = createLocalNotificationsMock();
    vi.doMock("sonner", () => ({ toast: toastMock }));
    vi.doMock("@capacitor/core", () => ({
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => "android",
      },
    }));
    vi.doMock("@capacitor/push-notifications", () => ({ PushNotifications: pushMock }));
    vi.doMock("@capacitor/haptics", () => ({
      Haptics: hapticsMock,
      NotificationType: { Success: "SUCCESS", Warning: "WARNING", Error: "ERROR" },
    }));
    vi.doMock("@capacitor/local-notifications", () => ({ LocalNotifications: localMock }));
    vi.doMock("@/integrations/supabase/client", () => ({
      supabase: { from: () => ({ upsert: vi.fn().mockResolvedValue({ error: null }) }) },
    }));

    window.localStorage.setItem(
      "ping:notif-prefs:user-muted",
      JSON.stringify({ messages: false, replies: true }),
    );

    const push = await import("@/lib/push-notifications");
    await push.enablePushNotifications({ userId: "user-muted" });

    // Muted category should NOT vibrate, schedule local chime, or toast
    pushListeners.get("pushNotificationReceived")?.({
      id: "muted-dm",
      title: "Muted DM",
      body: "Should stay quiet",
      data: { type: "message" },
    });
    expect(hapticsMock.vibrate).not.toHaveBeenCalled();
    expect(localMock.schedule).not.toHaveBeenCalled();
    expect(toastMock).not.toHaveBeenCalled();

    // Allowed category vibrates, and even if vibrate rejects, toast still displays cleanly
    hapticsMock.vibrate.mockRejectedValueOnce(new Error("No vibrator hardware"));
    pushListeners.get("pushNotificationReceived")?.({
      id: "allowed-reply",
      title: "Ada replied",
      body: "Nice work!",
      data: { type: "reply" },
    });
    expect(hapticsMock.vibrate).toHaveBeenCalledWith({ duration: 140 });
    expect(toastMock).toHaveBeenCalledWith(
      "Ada replied",
      expect.objectContaining({ description: "Nice work!" }),
    );
  });

  it("falls back to navigator.vibrate on web when Capacitor native haptics are unavailable", async () => {
    const webVibrate = vi.fn().mockReturnValue(true);
    Object.defineProperty(window.navigator, "vibrate", {
      value: webVibrate,
      configurable: true,
    });

    const hapticsMock = createHapticsMock();
    vi.doMock("@capacitor/core", () => ({
      Capacitor: {
        isNativePlatform: () => false,
        getPlatform: () => "web",
      },
    }));
    vi.doMock("@capacitor/haptics", () => ({
      Haptics: hapticsMock,
      NotificationType: { Success: "SUCCESS", Warning: "WARNING", Error: "ERROR" },
    }));

    const push = await import("@/lib/push-notifications");
    const triggered = await push.triggerPushNotificationHaptic("message");
    expect(triggered).toBe(true);
    expect(hapticsMock.vibrate).not.toHaveBeenCalled();
    expect(webVibrate).toHaveBeenCalledWith([60, 40, 60]);
  });

  it("silently rehydrates listeners and channels on startup only when permission is already granted", async () => {
    const pushMock = createPushMock("granted");
    const hapticsMock = createHapticsMock();
    vi.doMock("sonner", () => ({ toast: toastMock }));
    vi.doMock("@capacitor/core", () => ({
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => "android",
      },
    }));
    vi.doMock("@capacitor/push-notifications", () => ({ PushNotifications: pushMock }));
    vi.doMock("@capacitor/haptics", () => ({
      Haptics: hapticsMock,
      NotificationType: { Success: "SUCCESS", Warning: "WARNING", Error: "ERROR" },
    }));
    vi.doMock("@/integrations/supabase/client", () => ({
      supabase: { from: () => ({ upsert: vi.fn().mockResolvedValue({ error: null }) }) },
    }));

    const push = await import("@/lib/push-notifications");
    const navigate = vi.fn();

    const rehydrated = await push.rehydrateNativePushIfGranted({ navigate });
    expect(rehydrated).toBe(true);
    expect(pushMock.requestPermissions).not.toHaveBeenCalled();
    expect(pushMock.createChannel).toHaveBeenCalledTimes(4);
    expect(pushMock.getDeliveredNotifications).toHaveBeenCalledTimes(1);
    expect(pushMock.register).toHaveBeenCalledTimes(1);
  });

  it("reports clean unavailable error when Firebase google-services registrationError fires", async () => {
    const pushMock = createPushMock("prompt");
    const hapticsMock = createHapticsMock();
    pushMock.register = vi.fn().mockImplementation(async () => {
      pushListeners.get("registrationError")?.({
        error: "Default FirebaseApp is not initialized",
      });
    });

    vi.doMock("sonner", () => ({ toast: toastMock }));
    vi.doMock("@capacitor/core", () => ({
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => "android",
      },
    }));
    vi.doMock("@capacitor/push-notifications", () => ({ PushNotifications: pushMock }));
    vi.doMock("@capacitor/haptics", () => ({
      Haptics: hapticsMock,
      NotificationType: { Success: "SUCCESS", Warning: "WARNING", Error: "ERROR" },
    }));
    vi.doMock("@/integrations/supabase/client", () => ({
      supabase: { from: () => ({ upsert: vi.fn().mockResolvedValue({ error: null }) }) },
    }));

    const push = await import("@/lib/push-notifications");
    const res = await push.enablePushNotifications();
    expect(res).toEqual({
      status: "unavailable",
      reason: "Default FirebaseApp is not initialized",
    });
  });
});
