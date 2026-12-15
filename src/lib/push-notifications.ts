import { useSyncExternalStore } from "react";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { Haptics, NotificationType } from "@capacitor/haptics";
import {
  LocalNotifications,
  type ActionPerformed as LocalActionPerformed,
} from "@capacitor/local-notifications";
import {
  PushNotifications,
  type ActionPerformed,
  type PushNotificationSchema,
  type Token,
} from "@capacitor/push-notifications";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationKind,
  type NotificationPreferences,
} from "@/lib/notifications";
import {
  ANDROID_PUSH_CHANNELS,
  DEFAULT_ANDROID_PUSH_CHANNEL_ID,
  DEFAULT_NOTIFICATION_SOUND_ID,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SOUNDS,
  applyAlertReadStatus,
  applyAllAlertsRead,
  buildLocalNotificationAlertPayload,
  buildNotificationExportFilename,
  countUnreadPushAlerts,
  escapeCsvCell,
  filterPushAlertsByCategory,
  formatExactPushTimestamp,
  formatRelativePushTimestamp,
  getNotificationCategoryLabel,
  getNotificationSoundOption,
  isPushAlertAllowedByPreferences,
  mapPushKindToChannelId,
  maskPushToken,
  mergePushAlerts,
  normalizeNotificationCategory,
  normalizeNotificationSoundId,
  normalizePushKind,
  normalizePushUrlToInternalRoute,
  parseIncomingPushAlert,
  parseStoredPushAlerts,
  resolvePushAlertCategory,
  resolvePushAlertRoute,
  resolvePushHapticProfile,
  sanitizePushData,
  serializePushAlertsToCsv,
  serializePushAlertsToJson,
  type IncomingPushAlert,
  type LocalNotificationAlertPayload,
  type NotificationCategory,
  type NotificationExportFormat,
  type NotificationSoundId,
  type NotificationSoundOption,
  type NotificationSoundTone,
  type PushCategoryFilter,
  type PushHapticProfile,
} from "@/lib/push-alert-parser";
import { appPath } from "@/lib/site";

export {
  ANDROID_PUSH_CHANNELS,
  DEFAULT_ANDROID_PUSH_CHANNEL_ID,
  DEFAULT_NOTIFICATION_SOUND_ID,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SOUNDS,
  applyAlertReadStatus,
  applyAllAlertsRead,
  buildLocalNotificationAlertPayload,
  buildNotificationExportFilename,
  countUnreadPushAlerts,
  escapeCsvCell,
  filterPushAlertsByCategory,
  formatExactPushTimestamp,
  formatRelativePushTimestamp,
  getNotificationCategoryLabel,
  getNotificationSoundOption,
  serializePushAlertsToCsv,
  serializePushAlertsToJson,
  type NotificationExportFormat,
  isPushAlertAllowedByPreferences,
  mapPushKindToChannelId,
  maskPushToken,
  mergePushAlerts,
  normalizeNotificationCategory,
  normalizeNotificationSoundId,
  normalizePushKind,
  normalizePushUrlToInternalRoute,
  parseIncomingPushAlert,
  parseStoredPushAlerts,
  resolvePushAlertCategory,
  resolvePushAlertRoute,
  resolvePushHapticProfile,
  sanitizePushData,
  type IncomingPushAlert,
  type LocalNotificationAlertPayload,
  type NotificationCategory,
  type NotificationSoundId,
  type NotificationSoundOption,
  type NotificationSoundTone,
  type PushCategoryFilter,
  type PushHapticProfile,
};

export type NativePushPermissionState = "granted" | "denied" | "prompt" | "web";

export type PushRegistrationResult =
  | { status: "granted"; token: string | null; channelCount?: number }
  | { status: "denied" }
  | { status: "unavailable"; reason: string };

export interface PushNotificationStoreState {
  permission: NativePushPermissionState;
  token: string | null;
  registered: boolean;
  channelsReady: boolean;
  lastError: string | null;
  alerts: IncomingPushAlert[];
  deliveredCount: number;
  selectedSound: NotificationSoundId;
}

export interface PushRuntimeCallbacks {
  navigate?: ((path: string) => void) | undefined;
  onAlertReceived?: ((alert: IncomingPushAlert) => void) | undefined;
  onAlertTapped?: ((alert: IncomingPushAlert) => void) | undefined;
  onTokenRegistered?: ((token: string) => void) | undefined;
}

export const PUSH_ALERT_HISTORY_KEY = "ping_push_alert_history_v1";
export const PUSH_ALERT_SOUND_KEY = "ping_push_alert_sound_v1";
const PUSH_TOKEN_KEY = "ping_native_push_token_v1";
const PUSH_TOKEN_SYNCED_USER_KEY = "ping_native_push_user_v1";
const LOCAL_PREFS_PREFIX = "ping:notif-prefs:";
const MAX_RECENT_ALERTS = 25;
const REGISTRATION_EVENT_TIMEOUT_MS = 2500;

/* -------------------------------------------------------------------------- */
/*                       REACTIVE PUSH ALERT STORE                            */
/* -------------------------------------------------------------------------- */

const SERVER_PUSH_STATE: PushNotificationStoreState = {
  permission: "web",
  token: null,
  registered: false,
  channelsReady: false,
  lastError: null,
  alerts: [],
  deliveredCount: 0,
  selectedSound: DEFAULT_NOTIFICATION_SOUND_ID,
};

let pushStoreState: PushNotificationStoreState = {
  ...SERVER_PUSH_STATE,
  token: readStoredPushToken(),
};
let alertHistoryHydrated = false;
let localSoundChannelsInitialized = false;
let localNotificationIdSeq = 1000;

const pushStoreListeners = new Set<() => void>();

function emitPushStoreChange() {
  pushStoreListeners.forEach((fn) => fn());
}

function patchPushStore(partial: Partial<PushNotificationStoreState>) {
  pushStoreState = { ...pushStoreState, ...partial };
  emitPushStoreChange();
}

export function readStoredNotificationSound(): NotificationSoundId {
  if (typeof window === "undefined") return DEFAULT_NOTIFICATION_SOUND_ID;
  try {
    return normalizeNotificationSoundId(window.localStorage.getItem(PUSH_ALERT_SOUND_KEY));
  } catch {
    return DEFAULT_NOTIFICATION_SOUND_ID;
  }
}

function persistNotificationSound(soundId: NotificationSoundId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PUSH_ALERT_SOUND_KEY, soundId);
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

function persistPushAlerts(alerts: IncomingPushAlert[]): void {
  if (typeof window === "undefined") return;
  try {
    if (alerts.length === 0) {
      window.localStorage.removeItem(PUSH_ALERT_HISTORY_KEY);
    } else {
      window.localStorage.setItem(
        PUSH_ALERT_HISTORY_KEY,
        JSON.stringify(alerts.slice(0, MAX_RECENT_ALERTS)),
      );
    }
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export function readStoredPushAlerts(): IncomingPushAlert[] {
  if (typeof window === "undefined") return [];
  try {
    return parseStoredPushAlerts(
      window.localStorage.getItem(PUSH_ALERT_HISTORY_KEY),
      MAX_RECENT_ALERTS,
    );
  } catch {
    return [];
  }
}

/**
 * Hydrates previously received push notifications and saved sound selection from browser
 * localStorage into the reactive store. Safe to invoke inside `useEffect` without SSR mismatch.
 */
export function hydrateStoredPushAlerts(force = false): IncomingPushAlert[] {
  if (typeof window === "undefined") return pushStoreState.alerts;
  if (alertHistoryHydrated && !force) return pushStoreState.alerts;
  alertHistoryHydrated = true;

  const stored = readStoredPushAlerts();
  const storedSound = readStoredNotificationSound();

  if (stored.length === 0) {
    if (pushStoreState.selectedSound !== storedSound) {
      patchPushStore({ selectedSound: storedSound });
    }
    return pushStoreState.alerts;
  }

  const merged = mergePushAlerts(stored, pushStoreState.alerts, MAX_RECENT_ALERTS);
  patchPushStore({
    alerts: merged,
    deliveredCount: merged.filter((item) => !item.read).length,
    selectedSound: storedSound,
  });
  return merged;
}

function recordIncomingAlert(alert: IncomingPushAlert) {
  const base = alertHistoryHydrated ? pushStoreState.alerts : readStoredPushAlerts();
  alertHistoryHydrated = true;
  const nextAlerts = mergePushAlerts(base, [alert], MAX_RECENT_ALERTS);
  persistPushAlerts(nextAlerts);
  patchPushStore({
    alerts: nextAlerts,
    deliveredCount: nextAlerts.filter((item) => !item.read).length,
  });
}

/**
 * Parses and appends a push notification payload directly into the local alert history.
 */
export function recordPushNotification(
  notification: Partial<PushNotificationSchema>,
  source: "foreground" | "action" | "delivered" = "foreground",
): IncomingPushAlert {
  const alert = parseIncomingPushAlert(notification, source);
  recordIncomingAlert(alert);
  return alert;
}

function subscribePushStore(cb: () => void): () => void {
  pushStoreListeners.add(cb);
  return () => pushStoreListeners.delete(cb);
}

function getPushStoreSnapshot(): PushNotificationStoreState {
  return pushStoreState;
}

function getServerPushStoreSnapshot(): PushNotificationStoreState {
  return SERVER_PUSH_STATE;
}

export function usePushNotificationState(): PushNotificationStoreState {
  return useSyncExternalStore(subscribePushStore, getPushStoreSnapshot, getServerPushStoreSnapshot);
}

/* -------------------------------------------------------------------------- */
/*                        TOKEN & PREFERENCE STORAGE                          */
/* -------------------------------------------------------------------------- */

export function readStoredPushToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(PUSH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function storePushToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(PUSH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(PUSH_TOKEN_KEY);
      window.localStorage.removeItem(PUSH_TOKEN_SYNCED_USER_KEY);
    }
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

function readCachedUserNotificationPreferences(userId?: string | null): NotificationPreferences {
  if (typeof window === "undefined" || !userId) {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
  try {
    const raw = window.localStorage.getItem(`${LOCAL_PREFS_PREFIX}${userId}`);
    if (!raw) return DEFAULT_NOTIFICATION_PREFERENCES;
    return {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...(JSON.parse(raw) as Partial<NotificationPreferences>),
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

function isOptionalPushTableMissing(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; message?: string; status?: number };
  const msg = (e.message ?? "").toLowerCase();
  return (
    e.code === "PGRST205" ||
    e.code === "PGRST202" ||
    e.code === "42P01" ||
    e.code === "42703" ||
    e.status === 404 ||
    msg.includes("does not exist") ||
    msg.includes("user_push_tokens") ||
    msg.includes("user_privacy_preferences")
  );
}

/**
 * Syncs the device FCM/APNs token to the authenticated user's notification preferences
 * (and optional `user_push_tokens` table if provisioned), failing gracefully when offline
 * or when optional tables are not yet migrated.
 */
export async function syncPushTokenWithUser(
  userId: string | null | undefined,
  tokenOverride?: string | null,
): Promise<void> {
  if (!userId) return;
  const token = tokenOverride ?? readStoredPushToken();
  if (!token) return;

  const platformName = Capacitor.getPlatform();
  const normalizedPlatform =
    platformName === "android" || platformName === "ios" ? platformName : "web";
  try {
    const { error: rpcErr } = await (supabase as any).rpc("register_push_token", {
      _token: token,
      _platform: normalizedPlatform,
      _app_id: "app.lovable.pingbydot",
      _endpoint: null,
      _p256dh: null,
      _auth_secret: null,
      _device_label: null,
    });
    if (rpcErr) {
      const isMissingRpc =
        rpcErr.code === "PGRST202" ||
        rpcErr.code === "42883" ||
        String(rpcErr.message ?? "")
          .toLowerCase()
          .includes("register_push_token");
      if (isMissingRpc) {
        const { error: tokenErr } = await (supabase as any).from("user_push_tokens").upsert(
          {
            user_id: userId,
            token,
            platform: normalizedPlatform,
            app_id: "app.lovable.pingbydot",
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,token" },
        );
        if (tokenErr && !isOptionalPushTableMissing(tokenErr)) {
          console.warn("Push token sync warning:", tokenErr.message);
        }
      } else if (!isOptionalPushTableMissing(rpcErr)) {
        console.warn("Push token sync warning:", rpcErr.message);
      }
    }
  } catch {
    // Optional table may not be provisioned yet
  }

  try {
    const prefs = readCachedUserNotificationPreferences(userId);
    const nextPrefs: NotificationPreferences = { ...prefs, push_enabled: true };
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(`${LOCAL_PREFS_PREFIX}${userId}`, JSON.stringify(nextPrefs));
        window.localStorage.setItem(PUSH_TOKEN_SYNCED_USER_KEY, userId);
      } catch {
        // Ignore storage errors
      }
    }
    const { error: prefErr } = await (supabase as any).from("user_privacy_preferences").upsert(
      {
        user_id: userId,
        notification_preferences: nextPrefs,
      },
      { onConflict: "user_id" },
    );
    if (prefErr && !isOptionalPushTableMissing(prefErr)) {
      console.warn("Push preference sync warning:", prefErr.message);
    }
  } catch {
    // Non-fatal preference sync error
  }
}

/* -------------------------------------------------------------------------- */
/*                  CAPACITOR PUSH PLUGIN RUNTIME LIFECYCLE                   */
/* -------------------------------------------------------------------------- */

let pushListenersBound = false;
let channelsInitialized = false;
let activeUserId: string | null = null;
let callbacksRef: PushRuntimeCallbacks = {};
const pushHandles: PluginListenerHandle[] = [];
const pendingRegistrationWaiters = new Set<
  (outcome: { ok: true; token: string } | { ok: false; error: string }) => void
>();

function resolveRegistrationWaiters(
  outcome: { ok: true; token: string } | { ok: false; error: string },
) {
  for (const resolve of pendingRegistrationWaiters) {
    resolve(outcome);
  }
  pendingRegistrationWaiters.clear();
}

export function setPushRuntimeContext(
  callbacks: PushRuntimeCallbacks,
  userId?: string | null,
): void {
  callbacksRef = {
    ...callbacksRef,
    ...callbacks,
  };
  if (userId !== undefined) {
    activeUserId = userId;
  }
}

/**
 * Creates Ping's Android 8+ notification channels (matching `AndroidManifest.xml`'s
 * `com.google.firebase.messaging.default_notification_channel_id = ping_general`).
 * Safe no-op on iOS, web, or when `createChannel` is not supported.
 */
export async function ensureAndroidPushChannels(): Promise<number> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
    return 0;
  }
  if (typeof PushNotifications.createChannel !== "function") {
    return 0;
  }
  if (channelsInitialized) {
    return ANDROID_PUSH_CHANNELS.length;
  }

  let created = 0;
  for (const channel of ANDROID_PUSH_CHANNELS) {
    try {
      await PushNotifications.createChannel(channel);
      created += 1;
    } catch (err) {
      console.warn(`Failed to create Android push channel "${channel.id}":`, err);
    }
  }
  if (created > 0) {
    channelsInitialized = true;
    patchPushStore({ channelsReady: true });
  }
  return created;
}

function navigateToAlertRoute(route: string | null): void {
  if (!route) return;
  if (callbacksRef.navigate) {
    callbacksRef.navigate(route);
  } else if (typeof window !== "undefined") {
    window.location.href = appPath(route);
  }
}

/**
 * Triggers device haptic feedback via `@capacitor/haptics` when an incoming push
 * alert arrives (with Web Vibration API fallback on supported browsers).
 * Fails silently on devices without vibration hardware or restricted runtimes.
 */
export async function triggerPushNotificationHaptic(
  kind: NotificationKind = "system",
): Promise<boolean> {
  const profile = resolvePushHapticProfile(kind);

  if (Capacitor.isNativePlatform()) {
    try {
      if (Capacitor.getPlatform() === "ios" && typeof Haptics.notification === "function") {
        const type =
          profile.notificationType === "WARNING"
            ? NotificationType.Warning
            : profile.notificationType === "ERROR"
              ? NotificationType.Error
              : NotificationType.Success;
        await Haptics.notification({ type });
      }
      if (typeof Haptics.vibrate === "function") {
        await Haptics.vibrate({ duration: profile.vibrateDurationMs });
        return true;
      }
      return Capacitor.getPlatform() === "ios";
    } catch {
      return false;
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      return Boolean(navigator.vibrate([...profile.webPattern]));
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Creates Android 8+ LocalNotifications channels bound to each custom chime `.wav` file
 * in `android/app/src/main/res/raw/` so users can switch alert chimes reliably at runtime.
 */
export async function ensureLocalNotificationSoundChannels(): Promise<number> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
    return 0;
  }
  if (typeof LocalNotifications.createChannel !== "function") {
    return 0;
  }
  if (localSoundChannelsInitialized) {
    return NOTIFICATION_SOUNDS.length;
  }

  let created = 0;
  for (const sound of NOTIFICATION_SOUNDS) {
    try {
      await LocalNotifications.createChannel({
        id: sound.androidChannelId,
        name: `Ping Alerts (${sound.label})`,
        description: sound.description,
        importance: sound.soundFile ? 4 : 2,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: "#C7F36B",
        ...(sound.soundFile ? { sound: sound.soundFile } : {}),
      });
      created += 1;
    } catch (err) {
      console.warn(`Failed to create local sound channel "${sound.androidChannelId}":`, err);
    }
  }

  if (created > 0) {
    localSoundChannelsInitialized = true;
  }
  return created;
}

/**
 * Plays a short synthesized chime preview using the Web Audio API so users can audition
 * each unique notification sound directly in the Notifications panel or web app.
 */
export async function playChimePreview(soundId?: NotificationSoundId): Promise<boolean> {
  const activeId = soundId
    ? normalizeNotificationSoundId(soundId)
    : alertHistoryHydrated
      ? pushStoreState.selectedSound
      : readStoredNotificationSound();
  const option = getNotificationSoundOption(activeId);
  if (option.tones.length === 0 || typeof window === "undefined") {
    return false;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      await ctx.resume().catch(() => {});
    }
    const baseTime = ctx.currentTime;
    let maxEndSec = 0;

    for (const tone of option.tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startSec = baseTime + tone.delayMs / 1000;
      const durSec = tone.durationMs / 1000;
      const endSec = startSec + durSec;
      maxEndSec = Math.max(maxEndSec, endSec - baseTime);

      osc.type = tone.wave;
      osc.frequency.setValueAtTime(tone.freq, startSec);

      gain.gain.setValueAtTime(0.0001, startSec);
      gain.gain.linearRampToValueAtTime(tone.gain, startSec + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, endSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startSec);
      osc.stop(endSec + 0.02);
    }

    window.setTimeout(
      () => {
        void ctx.close().catch(() => {});
      },
      Math.ceil(maxEndSec * 1000) + 120,
    );

    return true;
  } catch {
    return false;
  }
}

/**
 * Saves the user's preferred notification chime sound and ensures matching native channels exist.
 */
export async function setNotificationSound(
  soundId: NotificationSoundId,
): Promise<NotificationSoundId> {
  const normalized = normalizeNotificationSoundId(soundId);
  persistNotificationSound(normalized);
  patchPushStore({ selectedSound: normalized });
  await ensureLocalNotificationSoundChannels();
  return normalized;
}

/**
 * Delivers an incoming foreground push alert with the user's selected custom chime via
 * `@capacitor/local-notifications` on native Android/iOS (or Web Audio chime on web).
 */
export async function deliverPushAlertWithCustomSound(
  alert: IncomingPushAlert,
  soundOverride?: NotificationSoundId,
): Promise<boolean> {
  const activeSound = soundOverride
    ? normalizeNotificationSoundId(soundOverride)
    : alertHistoryHydrated
      ? pushStoreState.selectedSound
      : readStoredNotificationSound();

  if (Capacitor.isNativePlatform()) {
    try {
      if (typeof LocalNotifications.checkPermissions === "function") {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display === "denied") {
          return false;
        }
      }
      await ensureLocalNotificationSoundChannels();
      if (typeof LocalNotifications.schedule !== "function") {
        return false;
      }

      localNotificationIdSeq = (localNotificationIdSeq % 2_000_000) + 1;
      const payload = buildLocalNotificationAlertPayload(
        alert,
        activeSound,
        localNotificationIdSeq,
      );
      await LocalNotifications.schedule({
        notifications: [
          {
            ...payload,
            schedule: { at: new Date(Date.now() + 50) },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (activeSound === "silent") {
    return false;
  }
  return playChimePreview(activeSound);
}

/**
 * Attaches Capacitor `PushNotifications` and `LocalNotifications` event listeners once while
 * keeping navigation & query-invalidation callback refs fresh across React renders.
 */
export async function bindNativePushListeners(callbacks?: PushRuntimeCallbacks): Promise<void> {
  if (callbacks) {
    setPushRuntimeContext(callbacks);
  }
  if (!Capacitor.isNativePlatform() || pushListenersBound) return;
  pushListenersBound = true;

  const registrationHandle = await PushNotifications.addListener("registration", (token: Token) => {
    const value = token?.value?.trim() || "";
    if (!value) return;
    storePushToken(value);
    patchPushStore({
      permission: "granted",
      token: value,
      registered: true,
      lastError: null,
    });
    resolveRegistrationWaiters({ ok: true, token: value });
    callbacksRef.onTokenRegistered?.(value);
    if (activeUserId) {
      void syncPushTokenWithUser(activeUserId, value);
    }
  });

  const registrationErrorHandle = await PushNotifications.addListener(
    "registrationError",
    (err: unknown) => {
      const detail =
        err && typeof err === "object" && "error" in err
          ? String((err as { error?: unknown }).error ?? "Push registration failed")
          : err instanceof Error
            ? err.message
            : "Push registration unavailable (ensure Firebase google-services.json is configured).";
      console.warn("Native push registration error:", detail);
      patchPushStore({
        registered: false,
        lastError: detail,
      });
      resolveRegistrationWaiters({ ok: false, error: detail });
    },
  );

  const receivedHandle = await PushNotifications.addListener(
    "pushNotificationReceived",
    (notification: PushNotificationSchema) => {
      const alert = parseIncomingPushAlert(notification, "foreground");
      recordIncomingAlert(alert);
      callbacksRef.onAlertReceived?.(alert);

      const prefs = readCachedUserNotificationPreferences(activeUserId);
      if (!isPushAlertAllowedByPreferences(alert.kind, prefs)) {
        return;
      }

      void triggerPushNotificationHaptic(alert.kind);
      void deliverPushAlertWithCustomSound(alert);

      if (alert.title || alert.body) {
        toast(alert.title, {
          description: alert.body || undefined,
          ...(alert.route
            ? {
                action: {
                  label: "Open",
                  onClick: () => {
                    markPushAlertRead(alert.id);
                    navigateToAlertRoute(alert.route);
                  },
                },
              }
            : {}),
        });
      }
    },
  );

  const actionHandle = await PushNotifications.addListener(
    "pushNotificationActionPerformed",
    (action: ActionPerformed) => {
      const alert = parseIncomingPushAlert(action.notification ?? {}, "action");
      recordIncomingAlert(alert);
      callbacksRef.onAlertTapped?.(alert);

      if (
        action.notification &&
        typeof PushNotifications.removeDeliveredNotifications === "function"
      ) {
        void PushNotifications.removeDeliveredNotifications({
          notifications: [action.notification],
        }).catch(() => {});
      }

      navigateToAlertRoute(alert.route);
    },
  );

  pushHandles.push(registrationHandle, registrationErrorHandle, receivedHandle, actionHandle);

  if (typeof LocalNotifications.addListener === "function") {
    try {
      const localActionHandle = await LocalNotifications.addListener(
        "localNotificationActionPerformed",
        (action: LocalActionPerformed) => {
          const extra = action.notification?.extra as
            { alertId?: string; route?: string | null } | undefined;
          if (extra?.alertId) {
            markPushAlertRead(extra.alertId);
          }
          if (extra?.route) {
            navigateToAlertRoute(extra.route);
          }
        },
      );
      pushHandles.push(localActionHandle);
    } catch {
      // Ignore if LocalNotifications listener is unavailable in a test/runtime shim
    }
  }
}

export function markPushAlertRead(alertId: string): void {
  const base = alertHistoryHydrated ? pushStoreState.alerts : readStoredPushAlerts();
  alertHistoryHydrated = true;
  if (base.length === 0) return;

  const nextAlerts = applyAlertReadStatus(base, alertId, true);
  persistPushAlerts(nextAlerts);
  patchPushStore({
    alerts: nextAlerts,
    deliveredCount: countUnreadPushAlerts(nextAlerts),
  });
}

export function markAllPushAlertsRead(): void {
  const base = alertHistoryHydrated ? pushStoreState.alerts : readStoredPushAlerts();
  alertHistoryHydrated = true;
  if (base.length === 0) return;

  const nextAlerts = applyAllAlertsRead(base);
  persistPushAlerts(nextAlerts);
  patchPushStore({
    alerts: nextAlerts,
    deliveredCount: 0,
  });
}

export function removePushAlert(alertId: string): void {
  const base = alertHistoryHydrated ? pushStoreState.alerts : readStoredPushAlerts();
  alertHistoryHydrated = true;
  if (base.length === 0) return;

  const nextAlerts = base.filter((a) => a.id !== alertId);
  persistPushAlerts(nextAlerts);
  patchPushStore({
    alerts: nextAlerts,
    deliveredCount: countUnreadPushAlerts(nextAlerts),
  });
}

export async function clearStoredPushAlerts(): Promise<void> {
  persistPushAlerts([]);
  patchPushStore({
    alerts: [],
    deliveredCount: 0,
  });
  await clearDeliveredPushNotifications();
}

export async function refreshDeliveredPushNotifications(): Promise<IncomingPushAlert[]> {
  if (
    !Capacitor.isNativePlatform() ||
    typeof PushNotifications.getDeliveredNotifications !== "function"
  ) {
    return hydrateStoredPushAlerts();
  }

  try {
    const res = await PushNotifications.getDeliveredNotifications();
    const delivered = Array.isArray(res?.notifications) ? res.notifications : [];
    const parsed = delivered.map((item) => parseIncomingPushAlert(item, "delivered"));
    const base = alertHistoryHydrated ? pushStoreState.alerts : readStoredPushAlerts();
    alertHistoryHydrated = true;
    const nextAlerts = mergePushAlerts(base, parsed, MAX_RECENT_ALERTS);
    persistPushAlerts(nextAlerts);
    patchPushStore({
      alerts: nextAlerts,
      deliveredCount: Math.max(delivered.length, nextAlerts.filter((a) => !a.read).length),
    });
    return nextAlerts;
  } catch {
    return pushStoreState.alerts;
  }
}

export async function clearDeliveredPushNotifications(): Promise<void> {
  const nextAlerts = pushStoreState.alerts.map((a) => ({ ...a, read: true }));
  persistPushAlerts(nextAlerts);
  patchPushStore({
    alerts: nextAlerts,
    deliveredCount: 0,
  });

  if (
    !Capacitor.isNativePlatform() ||
    typeof PushNotifications.removeAllDeliveredNotifications !== "function"
  ) {
    return;
  }

  try {
    await PushNotifications.removeAllDeliveredNotifications();
  } catch {
    // Non-fatal if OS notification manager rejects clear
  }
}

export async function getNativePushState(): Promise<NativePushPermissionState> {
  if (!Capacitor.isNativePlatform()) {
    patchPushStore({ permission: "web" });
    return "web";
  }
  try {
    const status = await PushNotifications.checkPermissions();
    const resolved: NativePushPermissionState =
      status.receive === "granted" ? "granted" : status.receive === "denied" ? "denied" : "prompt";
    patchPushStore({ permission: resolved });
    return resolved;
  } catch {
    patchPushStore({ permission: "prompt" });
    return "prompt";
  }
}

/**
 * Called during native app startup. If the user ALREADY granted push notification permission
 * in a prior session, ensures Android notification channels exist, attaches listeners,
 * refreshes delivered notifications, and re-registers with FCM/APNs for a fresh token.
 * NEVER triggers a permission prompt on startup.
 */
export async function rehydrateNativePushIfGranted(
  callbacks?: PushRuntimeCallbacks,
): Promise<boolean> {
  if (callbacks) {
    setPushRuntimeContext(callbacks);
  }
  if (!Capacitor.isNativePlatform()) return false;

  const state = await getNativePushState();
  if (state !== "granted") {
    return false;
  }

  await ensureAndroidPushChannels();
  await bindNativePushListeners(callbacks);
  await refreshDeliveredPushNotifications();
  try {
    await PushNotifications.register();
    return true;
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Push re-registration failed.";
    patchPushStore({ lastError: detail });
    return false;
  }
}

/**
 * Requests push notification permission (user opt-in only), creates Android notification
 * channels, binds listeners, registers with FCM/APNs, and resolves with the registration token.
 */
export async function enablePushNotifications(
  navigateOrOptions?:
    ((path: string) => void) | (PushRuntimeCallbacks & { userId?: string | null }),
): Promise<PushRegistrationResult> {
  const options: PushRuntimeCallbacks & { userId?: string | null } =
    typeof navigateOrOptions === "function"
      ? { navigate: navigateOrOptions }
      : (navigateOrOptions ?? {});

  setPushRuntimeContext(options, options.userId);

  if (!Capacitor.isNativePlatform()) {
    return { status: "unavailable", reason: "Push alerts require the Ping mobile app." };
  }

  try {
    let status = await PushNotifications.checkPermissions();
    if (status.receive !== "granted") {
      status = await PushNotifications.requestPermissions();
    }
    if (status.receive !== "granted") {
      patchPushStore({ permission: "denied", registered: false });
      return { status: "denied" };
    }

    patchPushStore({ permission: "granted", lastError: null });
    const channelCount = await ensureAndroidPushChannels();
    await bindNativePushListeners(options);

    const existingToken = readStoredPushToken();
    const tokenPromise = new Promise<
      { ok: true; token: string } | { ok: false; error: string } | null
    >((resolve) => {
      const waiter = (outcome: { ok: true; token: string } | { ok: false; error: string }) => {
        clearTimeout(timer);
        resolve(outcome);
      };
      const timer = setTimeout(() => {
        pendingRegistrationWaiters.delete(waiter);
        resolve(null);
      }, REGISTRATION_EVENT_TIMEOUT_MS);
      pendingRegistrationWaiters.add(waiter);
    });

    await PushNotifications.register();

    // Yield one microtask tick in case registration fires synchronously in tests or fast devices;
    // avoid blocking unnecessarily if a stored token already exists and no error occurred.
    const outcome = existingToken
      ? await Promise.race([
          tokenPromise,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 25)),
        ])
      : await Promise.race([
          tokenPromise,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 50)),
        ]);

    if (outcome && !outcome.ok) {
      return { status: "unavailable", reason: outcome.error };
    }

    const finalToken = (outcome && outcome.ok ? outcome.token : null) ?? readStoredPushToken();
    if (finalToken && activeUserId) {
      void syncPushTokenWithUser(activeUserId, finalToken);
    }

    return {
      status: "granted",
      token: finalToken,
      channelCount,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Push setup unavailable cleanly.";
    patchPushStore({ lastError: msg, registered: false });
    return { status: "unavailable", reason: msg };
  }
}

/**
 * Clears delivered notifications and local push alert state when a user signs out.
 */
export async function clearPushNotificationsOnSignOut(userId?: string | null): Promise<void> {
  const token = readStoredPushToken();
  activeUserId = null;

  if (userId && token) {
    try {
      const { error: rpcErr } = await (supabase as any).rpc("revoke_push_token", {
        _token: token,
        _reason: "sign_out",
      });
      if (rpcErr) {
        await (supabase as any)
          .from("user_push_tokens")
          .delete()
          .eq("user_id", userId)
          .eq("token", token);
      }
    } catch {
      // Optional table cleanup — ignore if table not present
    }
  }

  await clearDeliveredPushNotifications();
  persistPushAlerts([]);
  alertHistoryHydrated = false;
  patchPushStore({
    alerts: [],
    deliveredCount: 0,
  });
}

/**
 * Unregisters native push listeners (useful for clean shutdown or test resets).
 */
export async function teardownNativePushListeners(): Promise<void> {
  while (pushHandles.length > 0) {
    const handle = pushHandles.pop();
    try {
      await handle?.remove();
    } catch {
      // Ignore cleanup errors
    }
  }
  pushListenersBound = false;
  channelsInitialized = false;
  localSoundChannelsInitialized = false;
  alertHistoryHydrated = false;
  pendingRegistrationWaiters.clear();
}
