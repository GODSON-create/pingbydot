import crypto from "node:crypto";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationKind,
  type NotificationPreferences,
} from "@/lib/notifications";
import {
  isPushAlertAllowedByPreferences,
  mapPushKindToChannelId,
  normalizePushUrlToInternalRoute,
} from "@/lib/push-alert-parser";

export type PushPlatform = "web" | "android" | "ios";
export type PushProvider = "webpush" | "fcm" | "apns";

export interface PushProviderReadinessEntry {
  provider: PushProvider;
  configured: boolean;
  missingEnv: string[];
}

export interface PushReadinessReport {
  operational: boolean;
  providers: {
    webpush: PushProviderReadinessEntry;
    fcm: PushProviderReadinessEntry;
    apns: PushProviderReadinessEntry;
  };
}

export interface StoredPushTokenRecord {
  id: string;
  user_id: string;
  platform: PushPlatform;
  provider: PushProvider;
  token: string;
  endpoint?: string | null;
  p256dh?: string | null;
  auth_secret?: string | null;
  is_active: boolean;
}

export interface PushDispatchMessage {
  userId: string;
  notificationId?: string | null;
  eventKey: string;
  kind: NotificationKind;
  title: string;
  body: string;
  deepLink?: string | null;
  data?: Record<string, string>;
}

export interface ProviderSendOutcome {
  ok: boolean;
  statusCode?: number;
  retryable?: boolean;
  invalidToken?: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export interface PushDeliveryRecord {
  tokenId: string;
  platform: PushPlatform;
  provider: PushProvider;
  dedupeKey: string;
  status: "sent" | "failed" | "skipped_unconfigured" | "invalid_token" | "deduplicated";
  attempts: number;
  errorCode?: string;
  errorMessage?: string;
  tokenRevoked?: boolean;
}

export interface PushDispatchSummary {
  operational: boolean;
  deepLink: string;
  skippedByPreference: boolean;
  attempted: number;
  sent: number;
  failed: number;
  deduplicated: number;
  revokedTokens: number;
  skippedUnconfigured: number;
  results: PushDeliveryRecord[];
  readiness: PushReadinessReport;
}

export interface PushDispatchDeps {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  sleepMs?: (ms: number) => Promise<void>;
  hasSentDedupeKey?: (dedupeKey: string) => Promise<boolean>;
  recordResult?: (entry: {
    dedupeKey: string;
    notificationId?: string | null;
    userId: string;
    tokenId: string;
    platform: PushPlatform;
    provider: PushProvider;
    status: "sent" | "failed" | "skipped_unconfigured" | "invalid_token";
    attempts: number;
    errorCode?: string | null;
    errorMessage?: string | null;
    deepLink: string;
  }) => Promise<{ tokenRevoked?: boolean }>;
  senders?: Partial<
    Record<
      PushProvider,
      (
        token: StoredPushTokenRecord,
        payload: {
          title: string;
          body: string;
          deepLink: string;
          kind: NotificationKind;
          channelId: string;
          data: Record<string, string>;
        },
        env: Record<string, string | undefined>,
        fetchImpl: typeof fetch,
      ) => Promise<ProviderSendOutcome>
    >
  >;
}

function readEnv(override?: Record<string, string | undefined>): Record<string, string | undefined> {
  if (override) return override;
  return (typeof process !== "undefined" ? process.env : {}) as Record<string, string | undefined>;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function normalizePem(raw: string): string {
  return raw.replace(/\\n/g, "\n").trim();
}

export function getPushProviderReadiness(
  envOverride?: Record<string, string | undefined>,
): PushReadinessReport {
  const env = readEnv(envOverride);

  const webpushMissing: string[] = [];
  if (!env["VAPID_PUBLIC_KEY"]?.trim()) webpushMissing.push("VAPID_PUBLIC_KEY");
  if (!env["VAPID_PRIVATE_KEY"]?.trim()) webpushMissing.push("VAPID_PRIVATE_KEY");
  if (!env["VAPID_SUBJECT"]?.trim()) webpushMissing.push("VAPID_SUBJECT");

  const fcmMissing: string[] = [];
  const hasFcmStaticToken = Boolean(env["FCM_PROJECT_ID"]?.trim() && env["FCM_ACCESS_TOKEN"]?.trim());
  if (!hasFcmStaticToken) {
    if (!env["FCM_PROJECT_ID"]?.trim()) fcmMissing.push("FCM_PROJECT_ID");
    if (!env["FCM_CLIENT_EMAIL"]?.trim()) fcmMissing.push("FCM_CLIENT_EMAIL");
    if (!env["FCM_PRIVATE_KEY"]?.trim()) fcmMissing.push("FCM_PRIVATE_KEY");
  }

  const apnsMissing: string[] = [];
  if (!env["APNS_TEAM_ID"]?.trim()) apnsMissing.push("APNS_TEAM_ID");
  if (!env["APNS_KEY_ID"]?.trim()) apnsMissing.push("APNS_KEY_ID");
  if (!env["APNS_BUNDLE_ID"]?.trim()) apnsMissing.push("APNS_BUNDLE_ID");
  if (!env["APNS_PRIVATE_KEY"]?.trim()) apnsMissing.push("APNS_PRIVATE_KEY");

  const webpush: PushProviderReadinessEntry = {
    provider: "webpush",
    configured: webpushMissing.length === 0,
    missingEnv: webpushMissing,
  };
  const fcm: PushProviderReadinessEntry = {
    provider: "fcm",
    configured: fcmMissing.length === 0,
    missingEnv: fcmMissing,
  };
  const apns: PushProviderReadinessEntry = {
    provider: "apns",
    configured: apnsMissing.length === 0,
    missingEnv: apnsMissing,
  };

  return {
    operational: webpush.configured || fcm.configured || apns.configured,
    providers: { webpush, fcm, apns },
  };
}

export function sanitizePushDeepLink(route: string | null | undefined, fallback = "/inbox"): string {
  const raw = route ?? "";
  if (/[\r\n\t\0]/.test(raw)) return fallback;
  const cleaned = raw.trim();
  if (!cleaned || cleaned.startsWith("//")) return fallback;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      const host = parsed.hostname.toLowerCase();
      if (
        (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
        (host !== "justping.cv" && host !== "www.justping.cv" && host !== "localhost")
      ) {
        return fallback;
      }
    } catch {
      return fallback;
    }
  }
  const normalized = normalizePushUrlToInternalRoute(cleaned);
  if (!normalized || !normalized.startsWith("/") || normalized.startsWith("//")) {
    return fallback;
  }
  if (normalized.length > 200) {
    return fallback;
  }
  return normalized;
}

export function isSafeWebPushEndpoint(endpoint: string | null | undefined): boolean {
  if (!endpoint) return false;
  try {
    const u = new URL(endpoint.trim());
    if (u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^169\.254\./.test(host) ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80:")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function buildPushDedupeKey(params: {
  userId: string;
  tokenId: string;
  eventKey: string;
  notificationId?: string | null;
}): string {
  const base = `${params.userId}:${params.tokenId}:${params.notificationId || params.eventKey}`;
  return `push_${crypto.createHash("sha256").update(base).digest("hex").slice(0, 40)}`;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function sendPushWithRetries(
  fn: () => Promise<ProviderSendOutcome>,
  options?: {
    maxAttempts?: number;
    baseDelayMs?: number;
    sleepMs?: (ms: number) => Promise<void>;
  },
): Promise<ProviderSendOutcome & { attempts: number }> {
  const maxAttempts = Math.max(1, Math.min(5, options?.maxAttempts ?? 3));
  const baseDelayMs = Math.max(0, options?.baseDelayMs ?? 150);
  const sleep =
    options?.sleepMs ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let lastOutcome: ProviderSendOutcome = { ok: false, errorCode: "unknown" };
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      lastOutcome = await fn();
    } catch (err) {
      lastOutcome = {
        ok: false,
        retryable: true,
        errorCode: "network_error",
        errorMessage: err instanceof Error ? err.message : "Network error",
      };
    }

    if (lastOutcome.ok || lastOutcome.invalidToken || !lastOutcome.retryable) {
      return { ...lastOutcome, attempts: attempt };
    }

    if (attempt < maxAttempts && baseDelayMs > 0) {
      await sleep(baseDelayMs * Math.pow(2, attempt - 1));
    }
  }

  return { ...lastOutcome, attempts: maxAttempts };
}

let cachedFcmToken: { token: string; expiresAt: number } | null = null;

async function getFcmAccessToken(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const staticToken = env["FCM_ACCESS_TOKEN"]?.trim();
  if (staticToken) return staticToken;

  const now = Date.now();
  if (cachedFcmToken && cachedFcmToken.expiresAt > now + 60_000) {
    return cachedFcmToken.token;
  }

  const clientEmail = env["FCM_CLIENT_EMAIL"]?.trim();
  const privateKey = env["FCM_PRIVATE_KEY"]?.trim();
  if (!clientEmail || !privateKey) return null;

  const iat = Math.floor(now / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat,
      exp: iat + 3600,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const signature = base64UrlEncode(signer.sign(normalizePem(privateKey)));
  const assertion = `${unsigned}.${signature}`;

  const res = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!res.ok) return null;
  const body = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!body.access_token) return null;
  cachedFcmToken = {
    token: body.access_token,
    expiresAt: now + (body.expires_in ?? 3500) * 1000,
  };
  return body.access_token;
}

async function sendViaFcmV1(
  token: StoredPushTokenRecord,
  payload: {
    title: string;
    body: string;
    deepLink: string;
    kind: NotificationKind;
    channelId: string;
    data: Record<string, string>;
  },
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch,
): Promise<ProviderSendOutcome> {
  const projectId = env["FCM_PROJECT_ID"]?.trim();
  if (!projectId) {
    return { ok: false, errorCode: "unconfigured", errorMessage: "FCM_PROJECT_ID missing" };
  }
  const accessToken = await getFcmAccessToken(env, fetchImpl);
  if (!accessToken) {
    return { ok: false, retryable: true, errorCode: "fcm_auth_failed", errorMessage: "Could not obtain FCM token" };
  }

  const res = await fetchImpl(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: token.token,
          notification: {
            title: payload.title,
            body: payload.body,
          },
          data: {
            ...payload.data,
            kind: payload.kind,
            route: payload.deepLink,
            channelId: payload.channelId,
          },
          android: {
            priority: "high",
            notification: {
              channel_id: payload.channelId,
            },
          },
        },
      }),
    },
  );

  if (res.ok) return { ok: true, statusCode: res.status };
  const text = await res.text().catch(() => "");
  const isInvalid =
    res.status === 404 ||
    text.includes("UNREGISTERED") ||
    text.includes("INVALID_ARGUMENT") ||
    text.includes("SENDER_ID_MISMATCH");
  const retryable = !isInvalid && (res.status === 429 || res.status >= 500);

  return {
    ok: false,
    statusCode: res.status,
    invalidToken: isInvalid,
    retryable,
    errorCode: isInvalid ? "fcm_invalid_token" : `fcm_http_${res.status}`,
    errorMessage: text.slice(0, 240) || `FCM HTTP ${res.status}`,
  };
}

async function sendViaApns(
  token: StoredPushTokenRecord,
  payload: {
    title: string;
    body: string;
    deepLink: string;
    kind: NotificationKind;
    channelId: string;
    data: Record<string, string>;
  },
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch,
): Promise<ProviderSendOutcome> {
  const teamId = env["APNS_TEAM_ID"]?.trim();
  const keyId = env["APNS_KEY_ID"]?.trim();
  const bundleId = env["APNS_BUNDLE_ID"]?.trim();
  const privateKey = env["APNS_PRIVATE_KEY"]?.trim();
  if (!teamId || !keyId || !bundleId || !privateKey) {
    return { ok: false, errorCode: "unconfigured", errorMessage: "APNs credentials missing" };
  }

  const iat = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "ES256", kid: keyId }));
  const claim = base64UrlEncode(JSON.stringify({ iss: teamId, iat }));
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign("SHA256");
  signer.update(unsigned);
  const sig = base64UrlEncode(
    signer.sign({ key: normalizePem(privateKey), dsaEncoding: "ieee-p1363" }),
  );
  const jwt = `${unsigned}.${sig}`;
  const apnsHost =
    env["APNS_USE_SANDBOX"] === "1"
      ? "https://api.sandbox.push.apple.com"
      : "https://api.push.apple.com";

  const res = await fetchImpl(`${apnsHost}/3/device/${encodeURIComponent(token.token)}`, {
    method: "POST",
    headers: {
      Authorization: `bearer ${jwt}`,
      "apns-topic": bundleId,
      "apns-push-type": "alert",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      aps: {
        alert: { title: payload.title, body: payload.body },
        sound: "default",
      },
      route: payload.deepLink,
      kind: payload.kind,
      ...payload.data,
    }),
  });

  if (res.ok) return { ok: true, statusCode: res.status };
  const text = await res.text().catch(() => "");
  const isInvalid =
    res.status === 410 ||
    text.includes("BadDeviceToken") ||
    text.includes("Unregistered") ||
    text.includes("DeviceTokenNotForTopic");
  const retryable = !isInvalid && (res.status === 429 || res.status >= 500);

  return {
    ok: false,
    statusCode: res.status,
    invalidToken: isInvalid,
    retryable,
    errorCode: isInvalid ? "apns_invalid_token" : `apns_http_${res.status}`,
    errorMessage: text.slice(0, 240) || `APNs HTTP ${res.status}`,
  };
}

async function sendViaWebPush(
  token: StoredPushTokenRecord,
  _payload: {
    title: string;
    body: string;
    deepLink: string;
    kind: NotificationKind;
    channelId: string;
    data: Record<string, string>;
  },
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch,
): Promise<ProviderSendOutcome> {
  const pubKey = env["VAPID_PUBLIC_KEY"]?.trim();
  const privKey = env["VAPID_PRIVATE_KEY"]?.trim();
  const subject = env["VAPID_SUBJECT"]?.trim();
  if (!pubKey || !privKey || !subject) {
    return { ok: false, errorCode: "unconfigured", errorMessage: "VAPID credentials not configured" };
  }
  if (!isSafeWebPushEndpoint(token.endpoint)) {
    return {
      ok: false,
      invalidToken: true,
      errorCode: "invalid_webpush_endpoint",
      errorMessage: "Web Push endpoint is invalid or disallowed",
    };
  }

  const endpointUrl = new URL(token.endpoint!);
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      aud: endpointUrl.origin,
      exp: nowSec + 12 * 3600,
      sub: subject,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign("SHA256");
  signer.update(unsigned);
  const sig = base64UrlEncode(
    signer.sign({ key: normalizePem(privKey), dsaEncoding: "ieee-p1363" }),
  );
  const vapidJwt = `${unsigned}.${sig}`;

  const res = await fetchImpl(endpointUrl.href, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${vapidJwt}, k=${pubKey}`,
      TTL: "300",
      Urgency: "high",
      "Content-Length": "0",
    },
  });

  if (res.ok || res.status === 201) {
    return { ok: true, statusCode: res.status };
  }

  const errText = await res.text().catch(() => "");
  const isInvalid = res.status === 404 || res.status === 410;
  const retryable = res.status === 429 || res.status >= 500;
  return {
    ok: false,
    statusCode: res.status,
    invalidToken: isInvalid,
    retryable,
    errorCode: isInvalid ? "webpush_gone" : `webpush_http_${res.status}`,
    errorMessage: errText.slice(0, 240) || `Web Push HTTP ${res.status}`,
  };
}

export async function dispatchPushToUserTokens(
  message: PushDispatchMessage,
  tokens: StoredPushTokenRecord[],
  preferences: Partial<NotificationPreferences> | null | undefined,
  deps: PushDispatchDeps = {},
): Promise<PushDispatchSummary> {
  const env = readEnv(deps.env);
  const fetchImpl = deps.fetchImpl ?? fetch;
  const readiness = getPushProviderReadiness(env);
  const deepLink = sanitizePushDeepLink(message.deepLink, "/inbox");
  const mergedPrefs: NotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(preferences ?? {}),
  };

  if (preferences?.push_enabled === false || !isPushAlertAllowedByPreferences(message.kind, mergedPrefs)) {
    return {
      operational: readiness.operational,
      deepLink,
      skippedByPreference: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      deduplicated: 0,
      revokedTokens: 0,
      skippedUnconfigured: 0,
      results: [],
      readiness,
    };
  }

  const activeTokens = tokens.filter((t) => t.is_active && t.user_id === message.userId);
  const channelId = mapPushKindToChannelId(message.kind);
  const cleanTitle = message.title.trim().slice(0, 120) || "Ping";
  const cleanBody = message.body.trim().slice(0, 260);
  const safeData: Record<string, string> = {};
  for (const [k, v] of Object.entries(message.data ?? {})) {
    if (typeof v === "string" && k.length <= 40) {
      safeData[k] = v.slice(0, 200);
    }
  }

  const results: PushDeliveryRecord[] = [];
  let sent = 0;
  let failed = 0;
  let deduplicated = 0;
  let revokedTokens = 0;
  let skippedUnconfigured = 0;

  for (const token of activeTokens) {
    const dedupeKey = buildPushDedupeKey({
      userId: message.userId,
      tokenId: token.id,
      eventKey: message.eventKey,
      notificationId: message.notificationId ?? null,
    });

    if (deps.hasSentDedupeKey && (await deps.hasSentDedupeKey(dedupeKey))) {
      deduplicated += 1;
      results.push({
        tokenId: token.id,
        platform: token.platform,
        provider: token.provider,
        dedupeKey,
        status: "deduplicated",
        attempts: 0,
      });
      continue;
    }

    const customSender = deps.senders?.[token.provider];
    const providerConfigured = readiness.providers[token.provider].configured;

    if (!customSender && !providerConfigured) {
      skippedUnconfigured += 1;
      await deps.recordResult?.({
        dedupeKey,
        notificationId: message.notificationId ?? null,
        userId: message.userId,
        tokenId: token.id,
        platform: token.platform,
        provider: token.provider,
        status: "skipped_unconfigured",
        attempts: 1,
        errorCode: "provider_unconfigured",
        errorMessage: `Missing ${readiness.providers[token.provider].missingEnv.join(", ")}`,
        deepLink,
      });
      results.push({
        tokenId: token.id,
        platform: token.platform,
        provider: token.provider,
        dedupeKey,
        status: "skipped_unconfigured",
        attempts: 1,
        errorCode: "provider_unconfigured",
        errorMessage: `Missing ${readiness.providers[token.provider].missingEnv.join(", ")}`,
      });
      continue;
    }

    const sender =
      customSender ??
      (token.provider === "fcm"
        ? sendViaFcmV1
        : token.provider === "apns"
          ? sendViaApns
          : sendViaWebPush);

    const outcome = await sendPushWithRetries(
      () =>
        sender(
          token,
          {
            title: cleanTitle,
            body: cleanBody,
            deepLink,
            kind: message.kind,
            channelId,
            data: safeData,
          },
          env,
          fetchImpl,
        ),
      {
        maxAttempts: 3,
        baseDelayMs: 150,
        ...(deps.sleepMs ? { sleepMs: deps.sleepMs } : {}),
      },
    );

    const status: "sent" | "failed" | "invalid_token" = outcome.ok
      ? "sent"
      : outcome.invalidToken
        ? "invalid_token"
        : "failed";

    const recorded = await deps.recordResult?.({
      dedupeKey,
      notificationId: message.notificationId ?? null,
      userId: message.userId,
      tokenId: token.id,
      platform: token.platform,
      provider: token.provider,
      status,
      attempts: outcome.attempts,
      errorCode: outcome.errorCode ?? null,
      errorMessage: outcome.errorMessage ?? null,
      deepLink,
    });

    const wasRevoked = Boolean(recorded?.tokenRevoked || status === "invalid_token");
    if (status === "sent") sent += 1;
    else failed += 1;
    if (wasRevoked) revokedTokens += 1;

    results.push({
      tokenId: token.id,
      platform: token.platform,
      provider: token.provider,
      dedupeKey,
      status,
      attempts: outcome.attempts,
      ...(outcome.errorCode ? { errorCode: outcome.errorCode } : {}),
      ...(outcome.errorMessage ? { errorMessage: outcome.errorMessage } : {}),
      tokenRevoked: wasRevoked,
    });
  }

  return {
    operational: readiness.operational,
    deepLink,
    skippedByPreference: false,
    attempted: activeTokens.length,
    sent,
    failed,
    deduplicated,
    revokedTokens,
    skippedUnconfigured,
    results,
    readiness,
  };
}
