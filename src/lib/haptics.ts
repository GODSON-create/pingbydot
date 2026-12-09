/**
 * PING Tactile Haptic Feedback Service
 *
 * Wraps `@capacitor/haptics` (native iOS/Android Taptic Engine & Haptic Feedback)
 * with graceful fallback to `navigator.vibrate` on supported mobile browsers,
 * user preference persistence, and automatic respect for `prefers-reduced-motion`.
 *
 * Never throws in SSR, headless browsers, or unsupported desktop environments.
 */

import { useSyncExternalStore } from "react";

export type HapticPattern =
  "light" | "medium" | "heavy" | "selection" | "success" | "warning" | "error";

const HAPTICS_PREF_KEY = "ping_haptics_enabled_v1";

const WEB_VIBRATION_MS: Record<HapticPattern, number | number[]> = {
  selection: 8,
  light: 12,
  medium: 22,
  heavy: 36,
  success: [14, 32, 20],
  warning: [24, 36, 24],
  error: [32, 42, 32, 42, 24],
};

const listeners = new Set<() => void>();
let cachedEnabled: boolean | null = null;

function readEnabledPreference(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(HAPTICS_PREF_KEY);
    if (raw === "false" || raw === "0") return false;
    if (raw === "true" || raw === "1") return true;
  } catch {
    // Ignore restricted storage environments
  }
  return true;
}

export function getHapticsEnabled(): boolean {
  if (cachedEnabled === null) {
    cachedEnabled = readEnabledPreference();
  }
  return cachedEnabled;
}

export function setHapticsEnabled(enabled: boolean): void {
  cachedEnabled = Boolean(enabled);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(HAPTICS_PREF_KEY, cachedEnabled ? "true" : "false");
    } catch {
      // Ignore storage quota errors
    }
  }
  listeners.forEach((fn) => fn());
}

export function resetHapticsPreferenceForTests(): void {
  cachedEnabled = null;
}

function subscribeHaptics(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getServerHapticsSnapshot(): boolean {
  return true;
}

export function useHapticsEnabled(): boolean {
  return useSyncExternalStore(subscribeHaptics, getHapticsEnabled, getServerHapticsSnapshot);
}

export function prefersReducedMotion(): boolean {
  if (typeof document !== "undefined") {
    try {
      if (document.documentElement.getAttribute("data-reduced-motion") === "true") {
        return true;
      }
    } catch {
      // Ignore DOM access issues
    }
  }
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function shouldTriggerHaptics(options?: {
  enabled?: boolean;
  reducedMotion?: boolean;
}): boolean {
  const enabled = options?.enabled ?? getHapticsEnabled();
  const reduced = options?.reducedMotion ?? prefersReducedMotion();
  return enabled && !reduced;
}

export function getWebVibrationPattern(pattern: HapticPattern): number | number[] {
  return WEB_VIBRATION_MS[pattern];
}

function isCapacitorNativeRuntime(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap && typeof cap.isNativePlatform === "function") {
    try {
      return Boolean(cap.isNativePlatform());
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Fires tactile feedback for key user interactions (primary CTAs, likes, saves,
 * publishing content, task completion, or validation alerts).
 *
 * Uses `@capacitor/haptics` on native iOS/Android builds and gracefully falls back
 * to `navigator.vibrate` on mobile web when enabled and motion is not reduced.
 */
export async function triggerHaptic(pattern: HapticPattern = "light"): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!shouldTriggerHaptics()) return false;

  if (isCapacitorNativeRuntime()) {
    try {
      const { Haptics, ImpactStyle, NotificationType } = await import("@capacitor/haptics");
      switch (pattern) {
        case "selection":
          await Haptics.selectionStart();
          await Haptics.selectionChanged();
          await Haptics.selectionEnd();
          return true;
        case "light":
          await Haptics.impact({ style: ImpactStyle.Light });
          return true;
        case "medium":
          await Haptics.impact({ style: ImpactStyle.Medium });
          return true;
        case "heavy":
          await Haptics.impact({ style: ImpactStyle.Heavy });
          return true;
        case "success":
          await Haptics.notification({ type: NotificationType.Success });
          return true;
        case "warning":
          await Haptics.notification({ type: NotificationType.Warning });
          return true;
        case "error":
          await Haptics.notification({ type: NotificationType.Error });
          return true;
      }
    } catch {
      // Fall through to web vibration if plugin is unavailable
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      return Boolean(navigator.vibrate(getWebVibrationPattern(pattern)));
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Fire-and-forget convenience wrapper for UI click/submit handlers.
 */
export function fireHaptic(pattern: HapticPattern = "light"): void {
  void triggerHaptic(pattern);
}
