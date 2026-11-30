import test from "node:test";
import assert from "node:assert/strict";
import {
  ANDROID_PUSH_CHANNELS,
  DEFAULT_ANDROID_PUSH_CHANNEL_ID,
  DEFAULT_NOTIFICATION_SOUND_ID,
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
  serializePushAlertsToCsv,
  serializePushAlertsToJson,
} from "../src/lib/push-alert-parser";

test("defines default Android FCM channel matching AndroidManifest metadata", () => {
  const channelIds = ANDROID_PUSH_CHANNELS.map((c) => c.id);
  assert.ok(channelIds.includes(DEFAULT_ANDROID_PUSH_CHANNEL_ID));
  assert.deepEqual(channelIds, [
    "ping_general",
    "ping_messages",
    "ping_social",
    "ping_hubs_signals",
  ]);
});

test("normalizes push kinds and maps them to the right Android notification channels", () => {
  assert.equal(normalizePushKind("dm"), "message");
  assert.equal(normalizePushKind("broadcast"), "hub_activity");
  assert.equal(normalizePushKind("signal"), "opportunity");
  assert.equal(normalizePushKind("unknown_value"), "system");

  assert.equal(mapPushKindToChannelId("message"), "ping_messages");
  assert.equal(mapPushKindToChannelId("reply"), "ping_social");
  assert.equal(mapPushKindToChannelId("hub_activity"), "ping_hubs_signals");
  assert.equal(mapPushKindToChannelId("system"), "ping_general");
});

test("resolves HTTPS App Links, custom schemes, relative paths, and entity fallbacks safely", () => {
  assert.equal(
    normalizePushUrlToInternalRoute("https://www.justping.cv/app/p/ping-123?tab=replies"),
    "/p/ping-123?tab=replies",
  );
  assert.equal(
    normalizePushUrlToInternalRoute("pingbydot://inbox?conversation=conv_42"),
    "/inbox?conversation=conv_42",
  );
  assert.equal(normalizePushUrlToInternalRoute("/hubs/founders"), "/hubs/founders");
  assert.equal(normalizePushUrlToInternalRoute("javascript:alert(1)"), null);
  assert.equal(normalizePushUrlToInternalRoute("//evil.example/phish"), null);

  assert.equal(
    resolvePushAlertRoute({ conversation_id: "c-99" }),
    "/inbox?conversation=c-99",
  );
  assert.equal(resolvePushAlertRoute({ ping_id: "p-7" }), "/p/p-7");
  assert.equal(resolvePushAlertRoute({ hub_slug: "builders" }), "/hubs/builders");
  assert.equal(resolvePushAlertRoute({ signal_slug: "mit-grants" }), "/signals/mit-grants");
  assert.equal(resolvePushAlertRoute({ username: "@ada" }), "/@ada");
  assert.equal(resolvePushAlertRoute({ type: "dm" }), "/inbox");
});

test("parses foreground and action push payloads and honors notification preferences", () => {
  const alert = parseIncomingPushAlert(
    {
      id: "fcm-msg-1",
      title: "Ada replied",
      body: "Love the progress on Ping!",
      data: { type: "reply", ping_id: "p-404" },
    },
    "foreground",
  );
  assert.equal(alert.id, "fcm-msg-1");
  assert.equal(alert.kind, "reply");
  assert.equal(alert.channelId, "ping_social");
  assert.equal(alert.route, "/p/p-404");
  assert.equal(alert.read, false);

  const tapped = parseIncomingPushAlert(
    {
      id: "fcm-msg-2",
      title: "New message",
      data: { url: "https://www.justping.cv/app/inbox?conversation=abc" },
    },
    "action",
  );
  assert.equal(tapped.read, true);
  assert.equal(tapped.route, "/inbox?conversation=abc");

  const prefs = {
    replies: false,
    mentions: true,
    reactions: true,
    follows: true,
    messages: true,
    hubs: false,
    opportunities: true,
    spotlight: true,
    email_digest: false,
    push_enabled: true,
  };
  assert.equal(isPushAlertAllowedByPreferences("reply", prefs), false);
  assert.equal(isPushAlertAllowedByPreferences("message", prefs), true);
  assert.equal(isPushAlertAllowedByPreferences("hub_activity", prefs), false);
  assert.equal(isPushAlertAllowedByPreferences("system", prefs), true);
});

test("masks device push tokens safely for UI diagnostics", () => {
  assert.equal(maskPushToken(null), null);
  assert.equal(maskPushToken("short-tok"), "short-tok");
  assert.equal(
    maskPushToken("fcm_token_abcdefghijklmnopqrstuvwxyz_123456"),
    "fcm_toke…123456",
  );
});

test("parses stored push alerts defensively and merges newest alerts without duplicates", () => {
  assert.deepEqual(parseStoredPushAlerts(null), []);
  assert.deepEqual(parseStoredPushAlerts("{not-valid-json"), []);

  const raw = JSON.stringify([
    {
      id: "a1",
      title: "Valid Alert",
      body: "Hello",
      kind: "message",
      route: "javascript:alert(1)",
      receivedAt: "2026-11-29T10:00:00.000Z",
      read: false,
    },
    { id: "", title: "Missing id" },
    { id: "a1", title: "Duplicate id" },
  ]);
  const parsed = parseStoredPushAlerts(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]?.id, "a1");
  assert.equal(parsed[0]?.route, null);
  assert.equal(parsed[0]?.channelId, "ping_messages");

  const merged = mergePushAlerts(
    parsed,
    [
      {
        id: "a2",
        title: "Newer Alert",
        body: "Fresh",
        kind: "reply",
        category: "social",
        channelId: "ping_social",
        route: "/p/123",
        source: "foreground",
        receivedAt: "2026-11-29T12:00:00.000Z",
        data: {},
        read: false,
      },
    ],
    25,
  );
  assert.deepEqual(
    merged.map((m) => m.id),
    ["a2", "a1"],
  );
});

test("updates individual and bulk read status and counts unread alerts accurately", () => {
  const alerts = [
    parseIncomingPushAlert({ id: "u1", title: "First", body: "One" }, "foreground"),
    parseIncomingPushAlert({ id: "u2", title: "Second", body: "Two" }, "foreground"),
    parseIncomingPushAlert({ id: "u3", title: "Third", body: "Three" }, "action"),
  ];

  assert.equal(countUnreadPushAlerts(alerts), 2);

  const afterSingleRead = applyAlertReadStatus(alerts, "u1", true);
  assert.equal(afterSingleRead[0]?.read, true);
  assert.equal(afterSingleRead[1]?.read, false);
  assert.equal(countUnreadPushAlerts(afterSingleRead), 1);

  const afterAllRead = applyAllAlertsRead(afterSingleRead);
  assert.equal(countUnreadPushAlerts(afterAllRead), 0);
  assert.ok(afterAllRead.every((item) => item.read));
});

test("formats relative push timestamps across seconds, minutes, hours, days, and edge cases", () => {
  const now = Date.parse("2026-11-29T20:00:00.000Z");

  assert.equal(formatRelativePushTimestamp("not-a-date", now), "Just now");
  assert.equal(formatRelativePushTimestamp("2026-11-29T20:00:30.000Z", now), "Just now");
  assert.equal(formatRelativePushTimestamp("2026-11-29T19:59:40.000Z", now), "Just now");
  assert.equal(formatRelativePushTimestamp("2026-11-29T19:59:00.000Z", now), "1 minute ago");
  assert.equal(formatRelativePushTimestamp("2026-11-29T19:58:00.000Z", now), "2 minutes ago");
  assert.equal(formatRelativePushTimestamp("2026-11-29T19:00:00.000Z", now), "1 hour ago");
  assert.equal(formatRelativePushTimestamp("2026-11-29T15:00:00.000Z", now), "5 hours ago");
  assert.equal(formatRelativePushTimestamp("2026-11-28T20:00:00.000Z", now), "1 day ago");
  assert.equal(formatRelativePushTimestamp("2026-11-26T20:00:00.000Z", now), "3 days ago");
  assert.equal(formatRelativePushTimestamp("2026-09-29T20:00:00.000Z", now), "2 months ago");
  assert.equal(formatRelativePushTimestamp("2025-11-29T20:00:00.000Z", now), "1 year ago");

  assert.equal(formatExactPushTimestamp("invalid"), undefined);
  assert.ok(typeof formatExactPushTimestamp("2026-11-29T19:58:00.000Z") === "string");
});

test("resolves distinct haptic vibration profiles for message, hub/signal, social, and system alerts", () => {
  const dm = resolvePushHapticProfile("message");
  assert.equal(dm.vibrateDurationMs, 220);
  assert.equal(dm.notificationType, "SUCCESS");
  assert.deepEqual(dm.webPattern, [60, 40, 60]);

  const hub = resolvePushHapticProfile("hub_activity");
  assert.equal(hub.vibrateDurationMs, 180);
  assert.equal(hub.notificationType, "WARNING");

  const reply = resolvePushHapticProfile("reply");
  assert.equal(reply.vibrateDurationMs, 140);
  assert.equal(reply.notificationType, "SUCCESS");

  const system = resolvePushHapticProfile("system");
  assert.equal(system.vibrateDurationMs, 150);
});

test("categorizes notifications into System, Social, and Promotional and filters cleanly by category", () => {
  assert.equal(normalizeNotificationCategory("promo"), "promotional");
  assert.equal(normalizeNotificationCategory("marketing"), "promotional");
  assert.equal(normalizeNotificationCategory("security"), "system");
  assert.equal(normalizeNotificationCategory("community"), "social");
  assert.equal(normalizeNotificationCategory("unknown"), null);

  assert.equal(resolvePushAlertCategory("reply"), "social");
  assert.equal(resolvePushAlertCategory("opportunity"), "promotional");
  assert.equal(resolvePushAlertCategory("system"), "system");
  assert.equal(resolvePushAlertCategory("system", "promotional"), "promotional");

  const socialAlert = parseIncomingPushAlert(
    { id: "c1", title: "New Follower", data: { type: "follow" } },
    "foreground",
  );
  const promoAlert = parseIncomingPushAlert(
    { id: "c2", title: "Spring Spotlight Boost", data: { category: "promotional" } },
    "foreground",
  );
  const systemAlert = parseIncomingPushAlert(
    { id: "c3", title: "Security Checkup", data: { type: "system" } },
    "action",
  );

  assert.equal(socialAlert.category, "social");
  assert.equal(promoAlert.category, "promotional");
  assert.equal(systemAlert.category, "system");

  const list = [socialAlert, promoAlert, systemAlert];
  assert.deepEqual(
    filterPushAlertsByCategory(list, "social").map((a) => a.id),
    ["c1"],
  );
  assert.deepEqual(
    filterPushAlertsByCategory(list, "promotional").map((a) => a.id),
    ["c2"],
  );
  assert.deepEqual(
    filterPushAlertsByCategory(list, "system").map((a) => a.id),
    ["c3"],
  );
  assert.deepEqual(
    filterPushAlertsByCategory(list, "unread").map((a) => a.id),
    ["c1", "c2"],
  );
});

test("resolves custom notification sounds and builds Capacitor LocalNotifications alert payloads", () => {
  assert.equal(NOTIFICATION_SOUNDS.length, 5);
  assert.equal(normalizeNotificationSoundId("signal_bell"), "signal_bell");
  assert.equal(normalizeNotificationSoundId("unknown_chime"), DEFAULT_NOTIFICATION_SOUND_ID);

  const bell = getNotificationSoundOption("signal_bell");
  assert.equal(bell.soundFile, "signal_bell.wav");
  assert.equal(bell.androidChannelId, "ping_sound_signal_bell");

  const alert = parseIncomingPushAlert(
    {
      id: "sound-alert-1",
      title: "Direct Message",
      body: "Checking in!",
      data: { type: "message", conversation_id: "c-10" },
    },
    "foreground",
  );

  const payload = buildLocalNotificationAlertPayload(alert, "signal_bell", 1042);
  assert.equal(payload.id, 1042);
  assert.equal(payload.sound, "signal_bell.wav");
  assert.equal(payload.channelId, "ping_sound_signal_bell");
  assert.equal(payload.extra.route, "/inbox?conversation=c-10");
  assert.equal(payload.extra.soundId, "signal_bell");

  const silentPayload = buildLocalNotificationAlertPayload(alert, "silent", 1043);
  assert.equal(silentPayload.sound, undefined);
  assert.equal(silentPayload.channelId, "ping_sound_silent");
});

test("serializes notification history to JSON and RFC 4180 CSV with formula-injection protection", () => {
  const alerts = [
    parseIncomingPushAlert(
      {
        id: "exp-1",
        title: '=HYPERLINK("http://evil.example","Click")',
        body: 'Line 1, "quoted"\nLine 2',
        data: { type: "reply", ping_id: "p-99" },
      },
      "foreground",
    ),
    parseIncomingPushAlert(
      {
        id: "exp-2",
        title: "+SUM(A1:A2)",
        body: "Simple system update",
        data: { type: "system" },
      },
      "action",
    ),
  ];

  const jsonRaw = serializePushAlertsToJson(alerts, "2026-11-29T12:00:00.000Z");
  const parsed = JSON.parse(jsonRaw) as {
    schema: string;
    exportedAt: string;
    count: number;
    notifications: Array<{ id: string; title: string; read: boolean }>;
  };
  assert.equal(parsed.schema, "ping.notifications.backup.v1");
  assert.equal(parsed.exportedAt, "2026-11-29T12:00:00.000Z");
  assert.equal(parsed.count, 2);
  assert.equal(parsed.notifications[0]?.id, "exp-1");
  assert.equal(parsed.notifications[1]?.read, true);

  assert.equal(escapeCsvCell("=1+1"), "'=1+1");
  assert.equal(escapeCsvCell("+cmd"), "'+cmd");
  assert.equal(escapeCsvCell("plain"), "plain");

  const csv = serializePushAlertsToCsv(alerts);
  const lines = csv.split("\r\n");
  assert.equal(lines[0], "id,received_at,category,kind,title,body,read,route,channel_id,source");
  // Formula-injection leading = and + are neutralized with single quote
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil.example"",""Click"")"`));
  assert.ok(csv.includes("'+SUM(A1:A2)"));
  assert.ok(csv.includes(`"Line 1, ""quoted""\nLine 2"`));

  assert.equal(
    buildNotificationExportFilename("json", new Date("2026-11-29T12:00:00.000Z")),
    "ping-notifications-2026-11-29.json",
  );
  assert.equal(
    buildNotificationExportFilename("csv", new Date("2026-11-29T12:00:00.000Z")),
    "ping-notifications-2026-11-29.csv",
  );
});

