import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  getWebVibrationPattern,
  shouldTriggerHaptics,
} from "../src/lib/haptics";
import {
  isEnvelopeExpired,
  offlineClearStore,
  offlineDelete,
  offlineGet,
  offlinePut,
  saveOfflineDraft,
  loadOfflineDraft,
  deleteOfflineDraft,
  saveOfflineSnapshot,
  loadOfflineSnapshot,
  clearOfflineUserDataOnLogout,
} from "../src/lib/offline-store";
import {
  isSupabaseMissingOAuthSecretError,
  resolveGoogleAuthStrategy,
  SUPABASE_GOOGLE_OAUTH_SETUP_GUIDANCE,
} from "../src/lib/google-oauth-helpers";
import {
  getClipsFeatureConfig,
  getClipsUploadConfig,
  validateClipVideoFile,
} from "../src/lib/clips-validation";
import { FEATURE_FLAGS, isFeatureEnabled } from "../src/lib/feature-flags";
import {
  isUploadCancelledError,
  UploadCancelledError,
} from "../src/lib/resumable-upload";

test("Haptics gating respects enabled preference and reduced-motion accessibility", () => {
  assert.equal(shouldTriggerHaptics({ enabled: true, reducedMotion: false }), true);
  assert.equal(shouldTriggerHaptics({ enabled: false, reducedMotion: false }), false);
  assert.equal(shouldTriggerHaptics({ enabled: true, reducedMotion: true }), false);
  assert.deepEqual(getWebVibrationPattern("success"), [14, 32, 20]);
  assert.equal(getWebVibrationPattern("light"), 12);
});

test("Offline store persists snapshots, drafts, TTL expiry, and clears all stores on logout", async () => {
  await clearOfflineUserDataOnLogout();

  await saveOfflineSnapshot("clips_feed:all:recent", [{ id: "clip-1", caption: "Offline Clip" }], 60_000);
  const snap = await loadOfflineSnapshot<Array<{ id: string; caption: string }>>(
    "clips_feed:all:recent",
  );
  assert.ok(snap);
  assert.equal(snap.data.length, 1);
  assert.equal(snap.data[0]?.id, "clip-1");
  assert.equal(snap.isStale, false);

  await saveOfflineDraft("ping_draft_main", { content: "Draft saved offline", category: "progress" });
  const draft = await loadOfflineDraft<{ content: string; category: string }>("ping_draft_main");
  assert.deepEqual(draft, { content: "Draft saved offline", category: "progress" });

  await deleteOfflineDraft("ping_draft_main");
  assert.equal(await loadOfflineDraft("ping_draft_main"), null);

  await offlinePut("kv_cache", "short_ttl", { ok: true }, { ttlMs: 1 });
  assert.equal(isEnvelopeExpired({ expiresAt: Date.now() - 5 }), true);
  assert.equal(isEnvelopeExpired({ expiresAt: null }), false);
  await offlineDelete("kv_cache", "short_ttl");
  assert.equal(await offlineGet("kv_cache", "short_ttl"), null);

  await clearOfflineUserDataOnLogout();
  assert.equal(await loadOfflineSnapshot("clips_feed:all:recent"), null);
  await offlineClearStore("mutation_queue");
});

test("Google OAuth strategy routes production www.justping.cv & native Android to Supabase OAuth PKCE", () => {
  assert.equal(
    resolveGoogleAuthStrategy({
      hostname: "www.justping.cv",
      isNative: false,
      isFirebaseConfigured: true,
      canUseLovableBroker: false,
    }),
    "supabase_oauth",
  );

  assert.equal(
    resolveGoogleAuthStrategy({
      hostname: "localhost",
      isNative: true,
      isFirebaseConfigured: true,
      canUseLovableBroker: true,
    }),
    "supabase_oauth",
  );

  assert.equal(
    resolveGoogleAuthStrategy({
      hostname: "justping.lovable.app",
      isNative: false,
      isFirebaseConfigured: true,
      canUseLovableBroker: true,
    }),
    "lovable_broker",
  );

  assert.equal(
    resolveGoogleAuthStrategy({
      hostname: "localhost",
      isNative: false,
      isFirebaseConfigured: true,
      canUseLovableBroker: false,
    }),
    "firebase_popup",
  );

  assert.equal(
    isSupabaseMissingOAuthSecretError("Unsupported provider: missing OAuth secret"),
    true,
  );
  assert.match(SUPABASE_GOOGLE_OAUTH_SETUP_GUIDANCE, /Supabase Authentication/i);
});

test("Clips feature flags are unlocked by default and upload validation enforces env limits and formats", () => {
  assert.equal(FEATURE_FLAGS.clips_enabled.defaultEnabled, true);
  assert.equal(FEATURE_FLAGS.clips_uploads_enabled.defaultEnabled, true);
  assert.equal(FEATURE_FLAGS.clips_preview_enabled.defaultEnabled, true);
  assert.equal(isFeatureEnabled("clips_enabled"), true);
  assert.equal(isFeatureEnabled("clips_uploads_enabled"), true);
  assert.equal(isFeatureEnabled("clips_preview_enabled"), true);

  const featureDefaults = getClipsFeatureConfig({});
  assert.deepEqual(featureDefaults, {
    clips_enabled: true,
    clips_uploads_enabled: true,
    clips_preview_enabled: true,
  });

  const defaults = getClipsUploadConfig({});
  assert.equal(defaults.clips_enabled, true);
  assert.equal(defaults.clips_uploads_enabled, true);
  assert.equal(defaults.clips_preview_enabled, true);
  assert.equal(defaults.maxSizeMb, 50);
  assert.equal(defaults.maxDurationSec, 180);

  const custom = getClipsUploadConfig({
    VITE_CLIPS_MAX_SIZE_MB: "80",
    VITE_CLIPS_MAX_DURATION_SEC: "90",
  });
  assert.equal(custom.maxSizeMb, 80);
  assert.equal(custom.maxDurationSec, 90);

  assert.equal(
    validateClipVideoFile(
      { name: "demo.mp4", type: "video/mp4", size: 5 * 1024 * 1024, durationSec: 45 },
      custom,
    ).valid,
    true,
  );

  const emptyErr = validateClipVideoFile({ name: "empty.mp4", type: "video/mp4", size: 0 }, custom);
  assert.equal(emptyErr.valid, false);
  assert.match(emptyErr.error ?? "", /empty/i);

  const formatErr = validateClipVideoFile(
    { name: "virus.exe", type: "application/octet-stream", size: 1024 },
    custom,
  );
  assert.equal(formatErr.valid, false);
  assert.match(formatErr.error ?? "", /unsupported video format/i);

  const sizeErr = validateClipVideoFile(
    { name: "huge.mp4", type: "video/mp4", size: 81 * 1024 * 1024 },
    custom,
  );
  assert.equal(sizeErr.valid, false);
  assert.match(sizeErr.error ?? "", /80 MB/i);

  const zeroDurErr = validateClipVideoFile(
    { name: "zero.mp4", type: "video/mp4", size: 1024, durationSec: 0 },
    custom,
  );
  assert.equal(zeroDurErr.valid, false);
  assert.match(zeroDurErr.error ?? "", /greater than 0 seconds/i);

  const durErr = validateClipVideoFile(
    { name: "long.mp4", type: "video/mp4", size: 1024, durationSec: 120 },
    custom,
  );
  assert.equal(durErr.valid, false);
  assert.match(durErr.error ?? "", /90 seconds/i);

  assert.equal(isUploadCancelledError(new UploadCancelledError()), true);
  assert.equal(isUploadCancelledError({ name: "AbortError" }), true);
  assert.equal(isUploadCancelledError(new Error("network failed")), false);
});

test("Migration 0045 SQL enforces Clips counter guards, visibility-scoped replies, duplicate report guard, and storage cleanup", () => {
  const sqlPath = path.resolve(
    process.cwd(),
    "drizzle/migrations/0045_clips_security_counter_guards_and_cleanup.sql",
  );
  const sql = fs.readFileSync(sqlPath, "utf8");
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.guard_ping_clip_server_fields\(\)/);
  assert.match(sql, /NEW\.views_count := OLD\.views_count/);
  assert.match(sql, /NEW\.likes_count := OLD\.likes_count/);
  assert.match(sql, /NEW\.hidden_at := OLD\.hidden_at/);
  assert.match(sql, /CREATE TRIGGER trg_ping_clips_guard_server_fields/);
  assert.match(sql, /ON public\.clip_replies FOR SELECT/);
  assert.match(sql, /ON public\.clip_replies FOR INSERT/);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS clip_reports_open_unique_idx/);
  assert.match(sql, /CREATE TRIGGER trg_ping_clips_enqueue_media_cleanup/);
  assert.match(sql, /media_deletion_queue/);

  const journalPath = path.resolve(process.cwd(), "drizzle/migrations/meta/_journal.json");
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
    entries: Array<{ idx: number; tag: string }>;
  };
  assert.ok(
    journal.entries.some(
      (e) => e.idx === 45 && e.tag === "0045_clips_security_counter_guards_and_cleanup",
    ),
  );
});
