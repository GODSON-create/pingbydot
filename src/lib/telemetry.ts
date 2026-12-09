import { sanitizeErrorContext, sanitizeErrorMessage } from "@/lib/error-diagnostics";

export type Phase1TelemetryEvent =
  | "welcome_slide_viewed"
  | "welcome_skipped"
  | "auth_started"
  | "auth_completed"
  | "auth_failed"
  | "onboarding_step_saved"
  | "onboarding_completed"
  | "onboarding_skipped"
  | "api_error"
  | "performance_metric"
  | "media_upload_retried"
  | "account_data_exported"
  // Phase 8 — Honest Growth & Distribution Instrumentation (distinct funnel metrics)
  | "app_download_clicked"
  | "user_registered"
  | "active_user_session"
  | "first_ping_created"
  | "ping_created"
  | "ping_published"
  | "external_share_initiated"
  | "public_ping_viewed"
  | "returning_creator_published"
  | "subscription_activated";

export type GrowthMetricKey =
  | "downloads"
  | "registrations"
  | "active_users"
  | "first_ping_created"
  | "pings_created"
  | "pings_published"
  | "external_shares"
  | "public_ping_views"
  | "returning_creators"
  | "plus_subscribers"
  | "pro_subscribers"
  | "monthly_subscription_revenue_ngn";

export interface GrowthMetricDefinition {
  key: GrowthMetricKey;
  label: string;
  event: Phase1TelemetryEvent | "server_ledger";
  sourceOfTruth: "client_event" | "database_query" | "server_ledger";
  notes: string;
}

/**
 * Authoritative metric separation table for Ping V1 distribution readiness.
 * Downloads, registrations, active users, drafts/created Pings, published Pings,
 * shares, and paid subscriptions are never conflated or fabricated.
 */
export const GROWTH_METRIC_DEFINITIONS: readonly GrowthMetricDefinition[] = [
  {
    key: "downloads",
    label: "App Downloads Initiated",
    event: "app_download_clicked",
    sourceOfTruth: "client_event",
    notes: "APK download clicks and PWA install prompts — tracked separately from registrations.",
  },
  {
    key: "registrations",
    label: "Registered Users",
    event: "user_registered",
    sourceOfTruth: "database_query",
    notes: "Verified Supabase auth accounts with completed profile creation.",
  },
  {
    key: "active_users",
    label: "Active Users",
    event: "active_user_session",
    sourceOfTruth: "client_event",
    notes: "Authenticated users returning for a live session (distinct from total registrations).",
  },
  {
    key: "first_ping_created",
    label: "First Ping Created",
    event: "first_ping_created",
    sourceOfTruth: "client_event",
    notes: "First-time creator activation milestone.",
  },
  {
    key: "pings_created",
    label: "Total Pings Created",
    event: "ping_created",
    sourceOfTruth: "database_query",
    notes: "Includes immediate, scheduled, and queued Pings created by users.",
  },
  {
    key: "pings_published",
    label: "Total Pings Published",
    event: "ping_published",
    sourceOfTruth: "database_query",
    notes: "Publicly visible published Pings only (excludes drafts/scheduled/hidden).",
  },
  {
    key: "external_shares",
    label: "External Shares Initiated",
    event: "external_share_initiated",
    sourceOfTruth: "client_event",
    notes: "Honest share-sheet, copy-link, card-download, or social intent clicks.",
  },
  {
    key: "public_ping_views",
    label: "Public Ping Views",
    event: "public_ping_viewed",
    sourceOfTruth: "client_event",
    notes: "Public /p/:id visits (tracks guest vs authenticated separately).",
  },
  {
    key: "returning_creators",
    label: "Returning Creators",
    event: "returning_creator_published",
    sourceOfTruth: "database_query",
    notes: "Creators publishing again after their first Ping.",
  },
  {
    key: "plus_subscribers",
    label: "Builder Plus Subscribers",
    event: "subscription_activated",
    sourceOfTruth: "server_ledger",
    notes: "Active server-verified Plus entitlements (₦3,000/mo tier).",
  },
  {
    key: "pro_subscribers",
    label: "Builder Pro Subscribers",
    event: "subscription_activated",
    sourceOfTruth: "server_ledger",
    notes: "Active server-verified Pro entitlements (₦30,000/mo tier).",
  },
  {
    key: "monthly_subscription_revenue_ngn",
    label: "Monthly Subscription Revenue (NGN)",
    event: "server_ledger",
    sourceOfTruth: "server_ledger",
    notes: "Server-verified fiat settlement ledger only; excludes non-cash DOT activity credits.",
  },
] as const;

const SESSION_RESTORE_EVENT_KEY = "ping_telemetry_session_restored_v1";
const CREATOR_PUBLISHED_COUNT_KEY = "ping_creator_published_count_v1";

/**
 * Emits sanitized client product telemetry without ever sending PII, tokens, or credentials.
 */
export function trackEvent(
  event: Phase1TelemetryEvent,
  properties?: Record<string, string | number | boolean | null | undefined>,
): void {
  if (typeof window === "undefined") return;
  try {
    const cleanInput: Record<string, unknown> = {};
    if (properties) {
      for (const [key, value] of Object.entries(properties)) {
        if (value !== undefined) cleanInput[key] = value;
      }
    }
    const safeProps = sanitizeErrorContext(cleanInput);
    window.__lovableEvents?.track?.(event, safeProps);
  } catch {
    // Telemetry must never interrupt user workflows.
  }
}

export function trackSessionRestoredOnce(isNewUser: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (window.sessionStorage.getItem(SESSION_RESTORE_EVENT_KEY) === "1") return;
    window.sessionStorage.setItem(SESSION_RESTORE_EVENT_KEY, "1");
    trackEvent("auth_completed", {
      method: "session_restore",
      is_new_user: isNewUser,
    });
    trackEvent(isNewUser ? "user_registered" : "active_user_session", {
      source: "session_restore",
    });
  } catch {
    // Ignore sessionStorage restrictions in private contexts.
  }
}

export function clearSessionRestoredFlag(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_RESTORE_EVENT_KEY);
    for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith("ping_first_meaningful_session_v1:")) {
        window.sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore sessionStorage restrictions.
  }
}

export function trackPingLifecycle(params: {
  scheduled: boolean;
  queuedOffline: boolean;
  hasHub: boolean;
}): void {
  trackEvent("ping_created", {
    scheduled: params.scheduled,
    queued_offline: params.queuedOffline,
    has_hub: params.hasHub,
  });

  if (!params.scheduled && !params.queuedOffline) {
    trackEvent("ping_published", {
      has_hub: params.hasHub,
    });
  }

  if (typeof window === "undefined") return;
  try {
    const prevCount = Number(window.localStorage.getItem(CREATOR_PUBLISHED_COUNT_KEY) || "0") || 0;
    const nextCount = prevCount + 1;
    window.localStorage.setItem(CREATOR_PUBLISHED_COUNT_KEY, String(nextCount));
    if (prevCount === 0) {
      trackEvent("first_ping_created", {
        scheduled: params.scheduled,
        queued_offline: params.queuedOffline,
      });
    } else if (!params.scheduled && !params.queuedOffline) {
      trackEvent("returning_creator_published", {
        session_publish_count: nextCount,
      });
    }
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export function trackPublicPingViewedOnce(pingId: string, isAuthenticated: boolean): void {
  if (typeof window === "undefined" || !pingId) return;
  try {
    const key = `ping_public_viewed_v1:${pingId}`;
    if (window.sessionStorage.getItem(key) === "1") return;
    window.sessionStorage.setItem(key, "1");
    trackEvent("public_ping_viewed", {
      is_guest: !isAuthenticated,
    });
  } catch {
    // Ignore sessionStorage restrictions.
  }
}

export function trackExternalShareInitiated(targetType: string, destination: string): void {
  trackEvent("external_share_initiated", {
    target_type: targetType.slice(0, 32),
    destination: destination.slice(0, 32),
  });
}

export function trackAppDownloadClicked(
  platform: "android" | "ios" | "pwa" | "web",
  source: string,
): void {
  trackEvent("app_download_clicked", {
    platform,
    source: source.slice(0, 48),
  });
}

export function trackApiError(operation: string, error: unknown): void {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  trackEvent("api_error", {
    operation: operation.slice(0, 80),
    code: code.slice(0, 32) || "unknown",
    detail: sanitizeErrorMessage(error).slice(0, 180),
  });
}

export function trackPerformanceMetric(metric: string, durationMs: number, ok = true): void {
  trackEvent("performance_metric", {
    metric: metric.slice(0, 80),
    duration_ms: Math.max(0, Math.round(durationMs)),
    ok,
  });
}
