import { useSyncExternalStore } from "react";

export type DevicePermissionKey = "notifications" | "microphone" | "camera";
export type DevicePermissionStatus = "granted" | "denied" | "prompt" | "unsupported";

export interface DevicePermissionSnapshot {
  notifications: DevicePermissionStatus;
  microphone: DevicePermissionStatus;
  camera: DevicePermissionStatus;
}

export interface LocalStoragePrivacySummary {
  totalKeys: number;
  authKeys: number;
  cacheKeys: number;
  estimatedBytes: number;
  sampleCacheKeys: string[];
}

export const DEVICE_NOTIFICATION_MUTE_KEY = "ping:device-notif-muted:v1";

const muteListeners = new Set<() => void>();

function emitMuteChange(): void {
  muteListeners.forEach((fn) => fn());
}

export function isDeviceNotificationMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DEVICE_NOTIFICATION_MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDeviceNotificationMuted(muted: boolean): boolean {
  if (typeof window !== "undefined") {
    try {
      if (muted) {
        window.localStorage.setItem(DEVICE_NOTIFICATION_MUTE_KEY, "1");
      } else {
        window.localStorage.removeItem(DEVICE_NOTIFICATION_MUTE_KEY);
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  emitMuteChange();
  return muted;
}

function subscribeMuteStore(cb: () => void): () => void {
  muteListeners.add(cb);
  return () => muteListeners.delete(cb);
}

export function useDeviceNotificationMuted(): boolean {
  return useSyncExternalStore(
    subscribeMuteStore,
    isDeviceNotificationMuted,
    () => false,
  );
}

async function queryBrowserPermission(
  name: "notifications" | "microphone" | "camera",
): Promise<DevicePermissionStatus> {
  if (typeof window === "undefined") return "unsupported";

  if (name === "notifications") {
    if (typeof Notification === "undefined") return "unsupported";
    if (Notification.permission === "granted") return "granted";
    if (Notification.permission === "denied") return "denied";
    return "prompt";
  }

  const perms = (
    navigator as Navigator & {
      permissions?: { query?: (desc: { name: string }) => Promise<{ state?: string }> };
    }
  )?.permissions;

  if (perms?.query) {
    try {
      const res = await perms.query({ name });
      if (res.state === "granted" || res.state === "denied" || res.state === "prompt") {
        return res.state;
      }
    } catch {
      // Fallback below if browser rejects permission descriptor name
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function") {
    return "prompt";
  }
  return "unsupported";
}

/**
 * Passively inspects device permission states WITHOUT triggering any OS/browser permission prompt.
 */
export async function inspectDevicePermissions(): Promise<DevicePermissionSnapshot> {
  const [notifications, microphone, camera] = await Promise.all([
    queryBrowserPermission("notifications"),
    queryBrowserPermission("microphone"),
    queryBrowserPermission("camera"),
  ]);
  return { notifications, microphone, camera };
}

/**
 * Contextually requests a single permission strictly in response to an explicit user click.
 * Immediately stops any temporary media stream tracks after verification.
 */
export async function requestContextualPermission(
  permission: DevicePermissionKey,
): Promise<DevicePermissionStatus> {
  if (typeof window === "undefined") return "unsupported";

  if (permission === "notifications") {
    if (typeof Notification === "undefined" || typeof Notification.requestPermission !== "function") {
      return "unsupported";
    }
    try {
      const result = await Notification.requestPermission();
      return result === "granted" ? "granted" : result === "denied" ? "denied" : "prompt";
    } catch {
      return "denied";
    }
  }

  if (!navigator?.mediaDevices?.getUserMedia) {
    return "unsupported";
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia(
      permission === "microphone" ? { audio: true } : { video: true },
    );
    stream.getTracks().forEach((track) => track.stop());
    return "granted";
  } catch (err) {
    const errName = err instanceof Error ? err.name : "";
    if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
      return "denied";
    }
    if (errName === "NotFoundError" || errName === "OverconstrainedError") {
      return "unsupported";
    }
    return "denied";
  }
}

export function isAuthStorageKey(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    lower.startsWith("sb-") ||
    lower.includes("supabase.auth") ||
    lower.includes("auth-token") ||
    lower.startsWith("firebase:")
  );
}

/**
 * Inspects local browser storage keys transparently so users can see what Ping caches on-device.
 */
export function inspectLocalStoragePrivacy(): LocalStoragePrivacySummary {
  if (typeof window === "undefined") {
    return { totalKeys: 0, authKeys: 0, cacheKeys: 0, estimatedBytes: 0, sampleCacheKeys: [] };
  }

  try {
    let totalKeys = 0;
    let authKeys = 0;
    let cacheKeys = 0;
    let estimatedBytes = 0;
    const sampleCacheKeys: string[] = [];

    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      totalKeys += 1;
      const val = window.localStorage.getItem(key) ?? "";
      estimatedBytes += (key.length + val.length) * 2;
      if (isAuthStorageKey(key)) {
        authKeys += 1;
      } else {
        cacheKeys += 1;
        if (sampleCacheKeys.length < 8) {
          sampleCacheKeys.push(key);
        }
      }
    }

    return { totalKeys, authKeys, cacheKeys, estimatedBytes, sampleCacheKeys };
  } catch {
    return { totalKeys: 0, authKeys: 0, cacheKeys: 0, estimatedBytes: 0, sampleCacheKeys: [] };
  }
}

/**
 * Clears Ping's non-authentication local cache keys (drafts, UI prefs, offline snapshots, local alerts)
 * while strictly preserving active Supabase/Firebase authentication session tokens.
 */
export function clearNonAuthLocalCache(): { removedKeys: number; preservedAuthKeys: number } {
  if (typeof window === "undefined") {
    return { removedKeys: 0, preservedAuthKeys: 0 };
  }

  let removedKeys = 0;
  let preservedAuthKeys = 0;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (isAuthStorageKey(key)) {
        preservedAuthKeys += 1;
      } else {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
      removedKeys += 1;
    }
    emitMuteChange();
  } catch {
    // Ignore restricted storage errors
  }

  return { removedKeys, preservedAuthKeys };
}

export function formatStorageByteEstimate(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
