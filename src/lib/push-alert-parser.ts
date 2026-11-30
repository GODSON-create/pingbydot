import type { Channel, PushNotificationSchema } from "@capacitor/push-notifications";
import type { NotificationKind, NotificationPreferences } from "@/lib/notifications";

function stripPublicAppPrefix(pathname: string): string {
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const lower = normalized.toLowerCase();
  if (lower === "/app" || lower === "/app/") {
    return "/";
  }
  if (lower.startsWith("/app/")) {
    return normalized.slice(4) || "/";
  }
  return normalized;
}

/* -------------------------------------------------------------------------- */
/*                     ANDROID FCM NOTIFICATION CHANNELS                      */
/* -------------------------------------------------------------------------- */

export const DEFAULT_ANDROID_PUSH_CHANNEL_ID = "ping_general";

export const ANDROID_PUSH_CHANNELS: readonly Channel[] = [
  {
    id: DEFAULT_ANDROID_PUSH_CHANNEL_ID,
    name: "General Alerts",
    description: "General account and platform notifications from Ping by DOT.",
    importance: 4,
    visibility: 1,
    sound: "default",
    lights: true,
    lightColor: "#C7F36B",
    vibration: true,
  },
  {
    id: "ping_messages",
    name: "Direct & Group Messages",
    description: "Real-time direct messages and group chat alerts.",
    importance: 5,
    visibility: 0,
    sound: "default",
    lights: true,
    lightColor: "#C7F36B",
    vibration: true,
  },
  {
    id: "ping_social",
    name: "Replies, Mentions & Likes",
    description: "Replies, @mentions, reactions, and new followers on your Pings.",
    importance: 4,
    visibility: 1,
    sound: "default",
    lights: true,
    lightColor: "#C7F36B",
    vibration: true,
  },
  {
    id: "ping_hubs_signals",
    name: "Hubs, Events & Signals",
    description: "Community Hub updates, event reminders, and institutional Signals.",
    importance: 3,
    visibility: 1,
    sound: "default",
    lights: true,
    lightColor: "#D8B66A",
    vibration: true,
  },
] as const;

export type NotificationCategory = "system" | "social" | "promotional";

export type PushCategoryFilter = "all" | "unread" | NotificationCategory;

export const NOTIFICATION_CATEGORIES: readonly {
  id: NotificationCategory;
  label: string;
}[] = [
  { id: "social", label: "Social" },
  { id: "system", label: "System" },
  { id: "promotional", label: "Promotional" },
] as const;

export interface IncomingPushAlert {
  id: string;
  title: string;
  body: string;
  kind: NotificationKind;
  category: NotificationCategory;
  channelId: string;
  route: string | null;
  source: "foreground" | "action" | "delivered";
  receivedAt: string;
  data: Record<string, string>;
  read: boolean;
}

const VALID_KINDS = new Set<NotificationKind>([
  "reply",
  "mention",
  "reaction",
  "like",
  "comment",
  "follow",
  "message",
  "hub_activity",
  "opportunity",
  "application",
  "event",
  "system",
]);

function readStringField(
  data: Record<string, unknown> | undefined,
  keys: readonly string[],
): string | null {
  if (!data || typeof data !== "object") return null;
  for (const key of keys) {
    const val = data[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

export function normalizePushKind(raw: string | null | undefined): NotificationKind {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (VALID_KINDS.has(normalized as NotificationKind)) {
    return normalized as NotificationKind;
  }
  if (normalized === "dm" || normalized === "chat" || normalized === "direct_message") {
    return "message";
  }
  if (normalized === "hub" || normalized === "forum" || normalized === "broadcast") {
    return "hub_activity";
  }
  if (normalized === "signal" || normalized === "signals") {
    return "opportunity";
  }
  return "system";
}

export function normalizeNotificationCategory(
  raw: string | null | undefined,
): NotificationCategory | null {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (!normalized) return null;
  if (
    normalized === "social" ||
    normalized === "community" ||
    normalized === "messages" ||
    normalized === "message"
  ) {
    return "social";
  }
  if (
    normalized === "promotional" ||
    normalized === "promo" ||
    normalized === "promotion" ||
    normalized === "marketing" ||
    normalized === "offers" ||
    normalized === "offer" ||
    normalized === "campaign" ||
    normalized === "spotlight"
  ) {
    return "promotional";
  }
  if (
    normalized === "system" ||
    normalized === "security" ||
    normalized === "account" ||
    normalized === "update" ||
    normalized === "general"
  ) {
    return "system";
  }
  return null;
}

export function resolvePushAlertCategory(
  kind: NotificationKind,
  explicitCategory?: string | null,
  channelId?: string | null,
): NotificationCategory {
  const explicit = normalizeNotificationCategory(explicitCategory);
  if (explicit) return explicit;

  switch (kind) {
    case "message":
    case "reply":
    case "comment":
    case "mention":
    case "like":
    case "reaction":
    case "follow":
    case "hub_activity":
    case "event":
      return "social";
    case "opportunity":
    case "application":
      return "promotional";
    case "system":
    default:
      if (channelId === "ping_messages" || channelId === "ping_social") {
        return "social";
      }
      return "system";
  }
}

export function getNotificationCategoryLabel(category: NotificationCategory): string {
  switch (category) {
    case "social":
      return "Social";
    case "promotional":
      return "Promotional";
    case "system":
    default:
      return "System";
  }
}

export function filterPushAlertsByCategory(
  alerts: readonly IncomingPushAlert[],
  filter: PushCategoryFilter,
): IncomingPushAlert[] {
  if (filter === "all") return [...alerts];
  if (filter === "unread") return alerts.filter((alert) => !alert.read);
  return alerts.filter(
    (alert) =>
      (alert.category ??
        resolvePushAlertCategory(alert.kind, alert.data?.["category"], alert.channelId)) === filter,
  );
}

export function mapPushKindToChannelId(kind: NotificationKind): string {
  switch (kind) {
    case "message":
      return "ping_messages";
    case "reply":
    case "comment":
    case "mention":
    case "like":
    case "reaction":
    case "follow":
      return "ping_social";
    case "hub_activity":
    case "event":
    case "opportunity":
    case "application":
      return "ping_hubs_signals";
    default:
      return DEFAULT_ANDROID_PUSH_CHANNEL_ID;
  }
}

export function normalizePushUrlToInternalRoute(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Allow safe app-relative paths directly (reject protocol-relative "//evil.com")
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    try {
      const parsed = new URL(trimmed, "https://www.justping.cv");
      const internalPath = stripPublicAppPrefix(parsed.pathname || "/");
      return `${internalPath}${parsed.search}${parsed.hash}`;
    } catch {
      return null;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      const internalPath = stripPublicAppPrefix(parsed.pathname || "/");
      return `${internalPath}${parsed.search}${parsed.hash}`;
    }
    if (parsed.protocol === "pingbydot:") {
      const routeSegment = [parsed.host, parsed.pathname.replace(/^\/+/, "")]
        .filter(Boolean)
        .join("/");
      const normalizedPath = stripPublicAppPrefix(routeSegment ? `/${routeSegment}` : "/");
      return `${normalizedPath}${parsed.search}${parsed.hash}`;
    }
    // Reject javascript:, data:, file:, intent:, etc.
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves the destination in-app route from an incoming FCM/APNs data payload.
 * Supports explicit deep links (`url`, `href`, `route`, `deep_link`) as well as
 * structured entity fields (`conversation_id`, `ping_id`, `hub_slug`, `signal_slug`, `username`).
 */
export function resolvePushAlertRoute(data: Record<string, unknown> | undefined): string | null {
  if (!data || typeof data !== "object") return null;

  const explicitUrl = readStringField(data, ["url", "href", "route", "deep_link", "deepLink"]);
  if (explicitUrl) {
    const resolved = normalizePushUrlToInternalRoute(explicitUrl);
    if (resolved) return resolved;
  }

  const conversationId = readStringField(data, ["conversation_id", "conversationId"]);
  if (conversationId) {
    return `/inbox?conversation=${encodeURIComponent(conversationId)}`;
  }

  const pingId = readStringField(data, ["ping_id", "pingId"]);
  if (pingId) {
    return `/p/${encodeURIComponent(pingId)}`;
  }

  const hubSlug = readStringField(data, ["hub_slug", "hubSlug"]);
  if (hubSlug) {
    return `/hubs/${encodeURIComponent(hubSlug)}`;
  }

  const signalSlug = readStringField(data, ["signal_slug", "signalSlug"]);
  if (signalSlug) {
    return `/signals/${encodeURIComponent(signalSlug)}`;
  }

  const username = readStringField(data, ["username", "actor_username", "actorUsername"]);
  if (username) {
    return `/@${encodeURIComponent(username.replace(/^@/, ""))}`;
  }

  const kind = normalizePushKind(readStringField(data, ["kind", "type", "category"]));
  switch (kind) {
    case "message":
      return "/inbox";
    case "hub_activity":
    case "event":
      return "/hubs";
    case "opportunity":
    case "application":
      return "/signals";
    default:
      return null;
  }
}

export function sanitizePushData(data: unknown): Record<string, string> {
  if (!data || typeof data !== "object") return {};
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (typeof value === "string") {
      result[key] = value;
    } else if (typeof value === "number" || typeof value === "boolean") {
      result[key] = String(value);
    }
  }
  return result;
}

export function parseIncomingPushAlert(
  notification: Partial<PushNotificationSchema>,
  source: "foreground" | "action" | "delivered",
): IncomingPushAlert {
  const rawData =
    notification.data && typeof notification.data === "object"
      ? (notification.data as Record<string, unknown>)
      : undefined;
  const data = sanitizePushData(rawData);
  const kind = normalizePushKind(readStringField(rawData, ["kind", "type", "category"]));
  const explicitCategory = readStringField(rawData, ["notification_category", "category", "group"]);
  const explicitChannel = readStringField(rawData, ["channel_id", "channelId"]);
  const channelId = explicitChannel ?? mapPushKindToChannelId(kind);
  const category = resolvePushAlertCategory(kind, explicitCategory, channelId);
  const id =
    (typeof notification.id === "string" && notification.id.trim()) ||
    readStringField(rawData, ["notification_id", "notificationId", "message_id"]) ||
    `push_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const title =
    (typeof notification.title === "string" && notification.title.trim()) ||
    readStringField(rawData, ["title"]) ||
    "New activity on Ping";

  const body =
    (typeof notification.body === "string" && notification.body.trim()) ||
    readStringField(rawData, ["body", "message"]) ||
    "";

  return {
    id,
    title,
    body,
    kind,
    category,
    channelId,
    route: resolvePushAlertRoute(rawData),
    source,
    receivedAt: new Date().toISOString(),
    data,
    read: source === "action",
  };
}

export function isPushAlertAllowedByPreferences(
  kind: NotificationKind,
  prefs: NotificationPreferences,
): boolean {
  switch (kind) {
    case "reply":
    case "comment":
      return prefs.replies;
    case "mention":
      return prefs.mentions;
    case "like":
    case "reaction":
      return prefs.reactions;
    case "follow":
      return prefs.follows;
    case "message":
      return prefs.messages;
    case "hub_activity":
    case "event":
      return prefs.hubs;
    case "opportunity":
    case "application":
      return prefs.opportunities;
    case "system":
    default:
      return true;
  }
}

export function maskPushToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const trimmed = token.trim();
  if (trimmed.length <= 14) return trimmed;
  return `${trimmed.slice(0, 8)}…${trimmed.slice(-6)}`;
}

/**
 * Safely parses persisted push alerts from browser storage, discarding malformed entries
 * and capping the list to `maxItems`.
 */
export function parseStoredPushAlerts(raw: string | null, maxItems = 25): IncomingPushAlert[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: IncomingPushAlert[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj["id"] === "string" ? obj["id"].trim() : "";
      const title = typeof obj["title"] === "string" ? obj["title"].trim() : "";
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);

      const kind = normalizePushKind(typeof obj["kind"] === "string" ? obj["kind"] : undefined);
      const rawSource = obj["source"];
      const source: IncomingPushAlert["source"] =
        rawSource === "foreground" || rawSource === "action" || rawSource === "delivered"
          ? rawSource
          : "delivered";
      const rawRoute = typeof obj["route"] === "string" ? obj["route"] : null;
      const safeRoute = rawRoute ? normalizePushUrlToInternalRoute(rawRoute) : null;
      const receivedAt =
        typeof obj["receivedAt"] === "string" && !Number.isNaN(Date.parse(obj["receivedAt"]))
          ? obj["receivedAt"]
          : new Date(0).toISOString();

      const channelId =
        typeof obj["channelId"] === "string" && obj["channelId"].trim()
          ? obj["channelId"].trim()
          : mapPushKindToChannelId(kind);
      const cleanData = sanitizePushData(obj["data"]);
      const rawCategory =
        typeof obj["category"] === "string" ? obj["category"] : cleanData["category"];
      const category = resolvePushAlertCategory(kind, rawCategory, channelId);

      valid.push({
        id,
        title,
        body: typeof obj["body"] === "string" ? obj["body"] : "",
        kind,
        category,
        channelId,
        route: safeRoute,
        source,
        receivedAt,
        data: cleanData,
        read: Boolean(obj["read"]),
      });
      if (valid.length >= maxItems) break;
    }
    return valid;
  } catch {
    return [];
  }
}

/**
 * Merges incoming push alerts with existing stored alerts, deduplicating by `id`
 * and keeping the newest items first up to `maxItems`.
 */
export function mergePushAlerts(
  existing: readonly IncomingPushAlert[],
  incoming: readonly IncomingPushAlert[],
  maxItems = 25,
): IncomingPushAlert[] {
  const map = new Map<string, IncomingPushAlert>();
  for (const item of incoming) {
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  for (const item of existing) {
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt))
    .slice(0, maxItems);
}

/**
 * Returns a new alert list with the specified alert's `read` status updated.
 */
export function applyAlertReadStatus(
  alerts: readonly IncomingPushAlert[],
  alertId: string,
  read = true,
): IncomingPushAlert[] {
  return alerts.map((alert) => (alert.id === alertId ? { ...alert, read } : alert));
}

/**
 * Returns a new alert list with every alert marked as read.
 */
export function applyAllAlertsRead(alerts: readonly IncomingPushAlert[]): IncomingPushAlert[] {
  return alerts.map((alert) => (alert.read ? alert : { ...alert, read: true }));
}

/**
 * Counts how many push alerts are currently unread.
 */
export function countUnreadPushAlerts(alerts: readonly IncomingPushAlert[]): number {
  let count = 0;
  for (const alert of alerts) {
    if (!alert.read) count += 1;
  }
  return count;
}

/**
 * Formats an ISO notification timestamp into a human-friendly relative string
 * (e.g. "Just now", "2 minutes ago", "1 hour ago", "3 days ago").
 */
export function formatRelativePushTimestamp(iso: string, nowMs = Date.now()): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed) || parsed <= 0) return "Just now";

  const diffSeconds = Math.floor((nowMs - parsed) / 1000);
  if (diffSeconds < 45) return "Just now";

  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) {
    return diffMinutes === 1 ? "1 minute ago" : `${diffMinutes} minutes ago`;
  }

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? "1 hour ago" : `${diffHours} hours ago`;
  }

  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) {
    return diffDays === 1 ? "1 day ago" : `${diffDays} days ago`;
  }

  const diffMonths = Math.round(diffDays / 30);
  if (diffMonths < 12) {
    return diffMonths === 1 ? "1 month ago" : `${diffMonths} months ago`;
  }

  const diffYears = Math.max(1, Math.round(diffDays / 365));
  return diffYears === 1 ? "1 year ago" : `${diffYears} years ago`;
}

/**
 * Formats an ISO notification timestamp for accessible tooltips (e.g. `title` on `<time>`).
 */
export function formatExactPushTimestamp(iso: string): string | undefined {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed) || parsed <= 0) return undefined;
  try {
    return new Date(parsed).toLocaleString();
  } catch {
    return undefined;
  }
}

export interface PushHapticProfile {
  notificationType: "SUCCESS" | "WARNING" | "ERROR";
  vibrateDurationMs: number;
  webPattern: readonly number[];
}

/**
 * Resolves the haptic feedback profile (Capacitor Haptics vibration duration,
 * iOS notification feedback type, and web fallback pattern) for an alert kind.
 */
export function resolvePushHapticProfile(kind: NotificationKind): PushHapticProfile {
  switch (kind) {
    case "message":
      return {
        notificationType: "SUCCESS",
        vibrateDurationMs: 220,
        webPattern: [60, 40, 60],
      };
    case "opportunity":
    case "application":
    case "event":
    case "hub_activity":
      return {
        notificationType: "WARNING",
        vibrateDurationMs: 180,
        webPattern: [50, 30, 50],
      };
    case "reply":
    case "comment":
    case "mention":
    case "follow":
    case "like":
    case "reaction":
      return {
        notificationType: "SUCCESS",
        vibrateDurationMs: 140,
        webPattern: [45],
      };
    case "system":
    default:
      return {
        notificationType: "SUCCESS",
        vibrateDurationMs: 150,
        webPattern: [50],
      };
  }
}

export type NotificationSoundId =
  "ping_chime" | "dot_pulse" | "signal_bell" | "soft_drop" | "silent";

export interface NotificationSoundTone {
  freq: number;
  durationMs: number;
  delayMs: number;
  gain: number;
  wave: "sine" | "triangle";
}

export interface NotificationSoundOption {
  id: NotificationSoundId;
  label: string;
  description: string;
  soundFile: string | null;
  androidChannelId: string;
  tones: readonly NotificationSoundTone[];
}

export const DEFAULT_NOTIFICATION_SOUND_ID: NotificationSoundId = "ping_chime";

export const NOTIFICATION_SOUNDS: readonly NotificationSoundOption[] = [
  {
    id: "ping_chime",
    label: "Ping Chime",
    description: "Bright two-note Ping signature chime",
    soundFile: "ping_chime.wav",
    androidChannelId: "ping_sound_ping_chime",
    tones: [
      { freq: 880, delayMs: 0, durationMs: 140, gain: 0.22, wave: "sine" },
      { freq: 1318.5, delayMs: 95, durationMs: 220, gain: 0.18, wave: "sine" },
    ],
  },
  {
    id: "dot_pulse",
    label: "DOT Pulse",
    description: "Crisp three-step ascending pulse",
    soundFile: "dot_pulse.wav",
    androidChannelId: "ping_sound_dot_pulse",
    tones: [
      { freq: 587.33, delayMs: 0, durationMs: 110, gain: 0.22, wave: "triangle" },
      { freq: 880, delayMs: 120, durationMs: 110, gain: 0.22, wave: "triangle" },
      { freq: 1174.66, delayMs: 240, durationMs: 180, gain: 0.18, wave: "sine" },
    ],
  },
  {
    id: "signal_bell",
    label: "Signal Bell",
    description: "Resonant bell chime for high-priority alerts",
    soundFile: "signal_bell.wav",
    androidChannelId: "ping_sound_signal_bell",
    tones: [
      { freq: 1046.5, delayMs: 0, durationMs: 260, gain: 0.22, wave: "sine" },
      { freq: 1567.98, delayMs: 110, durationMs: 300, gain: 0.16, wave: "sine" },
    ],
  },
  {
    id: "soft_drop",
    label: "Soft Drop",
    description: "Gentle warm drop tone",
    soundFile: "soft_drop.wav",
    androidChannelId: "ping_sound_soft_drop",
    tones: [
      { freq: 659.25, delayMs: 0, durationMs: 160, gain: 0.18, wave: "sine" },
      { freq: 523.25, delayMs: 110, durationMs: 200, gain: 0.14, wave: "sine" },
    ],
  },
  {
    id: "silent",
    label: "Silent",
    description: "No alert chime (haptics & banner only)",
    soundFile: null,
    androidChannelId: "ping_sound_silent",
    tones: [],
  },
] as const;

const VALID_SOUND_IDS = new Set<NotificationSoundId>(NOTIFICATION_SOUNDS.map((item) => item.id));

export function normalizeNotificationSoundId(raw: string | null | undefined): NotificationSoundId {
  const normalized = (raw ?? "").trim().toLowerCase() as NotificationSoundId;
  return VALID_SOUND_IDS.has(normalized) ? normalized : DEFAULT_NOTIFICATION_SOUND_ID;
}

export function getNotificationSoundOption(
  raw: NotificationSoundId | string | null | undefined,
): NotificationSoundOption {
  const id = normalizeNotificationSoundId(raw);
  return NOTIFICATION_SOUNDS.find((item) => item.id === id) ?? NOTIFICATION_SOUNDS[0]!;
}

export interface LocalNotificationAlertPayload {
  id: number;
  title: string;
  body: string;
  channelId: string;
  sound?: string;
  extra: {
    alertId: string;
    category: NotificationCategory;
    route: string | null;
    soundId: NotificationSoundId;
  };
}

/**
 * Builds the Capacitor Local Notifications descriptor for delivering a push alert
 * with the user's selected custom chime sound and Android channel.
 */
export function buildLocalNotificationAlertPayload(
  alert: IncomingPushAlert,
  soundId: NotificationSoundId,
  numericId: number,
): LocalNotificationAlertPayload {
  const soundOpt = getNotificationSoundOption(soundId);
  return {
    id: numericId,
    title: alert.title,
    body: alert.body || "New notification from Ping",
    channelId: soundOpt.androidChannelId,
    ...(soundOpt.soundFile ? { sound: soundOpt.soundFile } : {}),
    extra: {
      alertId: alert.id,
      category: alert.category,
      route: alert.route,
      soundId: soundOpt.id,
    },
  };
}

/* -------------------------------------------------------------------------- */
/*                 NOTIFICATION HISTORY EXPORT (JSON & CSV)                   */
/* -------------------------------------------------------------------------- */

export type NotificationExportFormat = "json" | "csv";

const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet formula injection.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = CSV_FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildNotificationExportFilename(
  format: NotificationExportFormat,
  now = new Date(),
): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  return `ping-notifications-${yyyy}-${mm}-${dd}.${format}`;
}

export function serializePushAlertsToJson(
  alerts: readonly IncomingPushAlert[],
  exportedAt = new Date().toISOString(),
): string {
  return JSON.stringify(
    {
      schema: "ping.notifications.backup.v1",
      exportedAt,
      count: alerts.length,
      notifications: alerts.map((alert) => ({
        id: alert.id,
        title: alert.title,
        body: alert.body,
        category:
          alert.category ??
          resolvePushAlertCategory(alert.kind, alert.data?.["category"], alert.channelId),
        kind: alert.kind,
        read: Boolean(alert.read),
        receivedAt: alert.receivedAt,
        route: alert.route,
        channelId: alert.channelId,
        source: alert.source,
        data: alert.data ?? {},
      })),
    },
    null,
    2,
  );
}

export function serializePushAlertsToCsv(alerts: readonly IncomingPushAlert[]): string {
  const header = [
    "id",
    "received_at",
    "category",
    "kind",
    "title",
    "body",
    "read",
    "route",
    "channel_id",
    "source",
  ].join(",");

  const rows = alerts.map((alert) => {
    const category =
      alert.category ??
      resolvePushAlertCategory(alert.kind, alert.data?.["category"], alert.channelId);
    return [
      escapeCsvCell(alert.id),
      escapeCsvCell(alert.receivedAt),
      escapeCsvCell(category),
      escapeCsvCell(alert.kind),
      escapeCsvCell(alert.title),
      escapeCsvCell(alert.body),
      escapeCsvCell(alert.read ? "true" : "false"),
      escapeCsvCell(alert.route ?? ""),
      escapeCsvCell(alert.channelId),
      escapeCsvCell(alert.source),
    ].join(",");
  });

  return [header, ...rows].join("\r\n");
}
