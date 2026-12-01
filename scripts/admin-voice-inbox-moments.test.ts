import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  BUILDER_PRO_TEST_COHORT,
  PRIMARY_ADMIN_USERNAME,
  findTestCohortMember,
  isDesignatedPrimaryAdminHandle,
  normalizeHandle,
  orderMomentsForInbox,
} from "../src/lib/test-cohort";
import {
  buildVoiceNoteFile,
  createSafeMediaRecorder,
  normalizeRecordedAudioMime,
  selectSupportedAudioMimeType,
} from "../src/lib/voice-recorder";
import {
  detectMediaKind,
  resolveNormalizedMime,
  validateMediaUpload,
} from "../src/lib/shield";

test("Builder Pro test cohort defines the exact 8 accounts with only @iamdumvictor1 as designated admin", () => {
  const expectedHandles = [
    "iamdumvictor1",
    "victech17",
    "arise",
    "pingbydot",
    "avantageofficial",
    "godspeaceofficial",
    "hot",
    "archibonguwem01",
  ];

  assert.equal(BUILDER_PRO_TEST_COHORT.length, 8);
  assert.deepEqual(
    BUILDER_PRO_TEST_COHORT.map((entry) => entry.username),
    expectedHandles,
  );

  const designatedAdmins = BUILDER_PRO_TEST_COHORT.filter((entry) => entry.isDesignatedAdmin);
  assert.equal(designatedAdmins.length, 1);
  assert.equal(designatedAdmins[0]?.username, PRIMARY_ADMIN_USERNAME);
  assert.equal(PRIMARY_ADMIN_USERNAME, "iamdumvictor1");
});

test("handle normalization and primary admin predicate never elevate non-admin cohort accounts", () => {
  assert.equal(normalizeHandle("  @IamDumVictor1  "), "iamdumvictor1");
  assert.equal(normalizeHandle(null), "");
  assert.equal(normalizeHandle(undefined), "");

  assert.equal(isDesignatedPrimaryAdminHandle("iamdumvictor1"), true);
  assert.equal(isDesignatedPrimaryAdminHandle("@IamDumVictor1"), true);

  for (const member of BUILDER_PRO_TEST_COHORT) {
    assert.equal(findTestCohortMember(`@${member.username.toUpperCase()}`)?.username, member.username);
    if (member.username !== "iamdumvictor1") {
      assert.equal(
        isDesignatedPrimaryAdminHandle(member.username),
        false,
        `${member.username} must NOT be designated as an admin`,
      );
    }
  }

  assert.equal(isDesignatedPrimaryAdminHandle("random_user"), false);
  assert.equal(isDesignatedPrimaryAdminHandle(""), false);
});

test("orderMomentsForInbox orders current user first, then unseen peers, other unseen, seen peers, other seen", () => {
  const input = [
    { id: "m-other-seen", author: { id: "other-seen" }, hasUnseen: false },
    { id: "m-peer-seen", author: { id: "peer-seen" }, hasUnseen: false },
    { id: "m-other-unseen", author: { id: "other-unseen" }, hasUnseen: true },
    { id: "m-peer-unseen", author: { id: "peer-unseen" }, hasUnseen: true },
    { id: "m-me", author: { id: "me" }, hasUnseen: false },
  ];
  const snapshot = input.map((item) => item.id);

  const ordered = orderMomentsForInbox(input, "me", ["peer-seen", "peer-unseen"]);
  assert.deepEqual(
    ordered.map((item) => item.id),
    ["m-me", "m-peer-unseen", "m-other-unseen", "m-peer-seen", "m-other-seen"],
  );
  // Original array must not be mutated
  assert.deepEqual(
    input.map((item) => item.id),
    snapshot,
  );
});

test("normalizeRecordedAudioMime coerces browser-misreported video/webm, video/mp4, m4a, opus, and codecs", () => {
  assert.deepEqual(normalizeRecordedAudioMime("video/webm;codecs=opus", null), {
    mimeType: "audio/webm",
    extension: "webm",
  });
  assert.deepEqual(normalizeRecordedAudioMime("video/mp4", null), {
    mimeType: "audio/mp4",
    extension: "m4a",
  });
  assert.deepEqual(normalizeRecordedAudioMime("audio/x-m4a", null), {
    mimeType: "audio/mp4",
    extension: "m4a",
  });
  assert.deepEqual(normalizeRecordedAudioMime("audio/mp4;codecs=mp4a.40.2", null), {
    mimeType: "audio/mp4",
    extension: "m4a",
  });
  assert.deepEqual(normalizeRecordedAudioMime("audio/opus", null), {
    mimeType: "audio/ogg",
    extension: "ogg",
  });
  assert.deepEqual(normalizeRecordedAudioMime("audio/x-aac", null), {
    mimeType: "audio/aac",
    extension: "aac",
  });
});

test("buildVoiceNoteFile rejects empty audio and normalizes non-empty audio chunks", () => {
  const empty = buildVoiceNoteFile([], "audio/webm", null);
  assert.ok("error" in empty);

  const valid = buildVoiceNoteFile([new Uint8Array([1, 2, 3, 4])], "video/webm;codecs=opus", null);
  assert.ok("file" in valid);
  assert.equal(valid.mimeType, "audio/webm");
  assert.equal(valid.file.type, "audio/webm");
  assert.match(valid.file.name, /^voice-note-\d+\.webm$/);
  assert.equal(valid.file.size, 4);
});

test("createSafeMediaRecorder gracefully falls back when options or mimeType throw NotSupportedError", () => {
  const attempts: Array<MediaRecorderOptions | undefined> = [];

  class FlakyMediaRecorder {
    mimeType = "audio/mp4";
    constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
      attempts.push(options);
      if (options?.audioBitsPerSecond) {
        const err = new Error("Bitrate unsupported");
        err.name = "NotSupportedError";
        throw err;
      }
      if (options?.mimeType) {
        const err = new Error("Mime unsupported");
        err.name = "NotSupportedError";
        throw err;
      }
    }
  }

  const negotiated = selectSupportedAudioMimeType({
    isTypeSupported: (mime) => mime === "audio/webm;codecs=opus",
  });
  assert.equal(negotiated?.baseMimeType, "audio/webm");

  const fakeStream = {} as MediaStream;
  const recorder = createSafeMediaRecorder(
    fakeStream,
    negotiated,
    FlakyMediaRecorder as unknown as typeof MediaRecorder,
  );
  assert.ok(recorder);
  assert.equal(attempts.length, 3);
  assert.equal(attempts[0]?.audioBitsPerSecond, 32_000);
  assert.equal(attempts[1]?.mimeType, "audio/webm;codecs=opus");
  assert.equal(attempts[2], undefined);
});

test("shield media validation classifies voice-note webm/mp4 as audio without breaking regular video files", () => {
  const emptyTypeVoice = { name: "voice-note-1700000000.webm", type: "", size: 2048 };
  assert.equal(resolveNormalizedMime(emptyTypeVoice), "audio/webm");
  assert.equal(detectMediaKind(emptyTypeVoice), "audio");
  assert.equal(validateMediaUpload(emptyTypeVoice, "audio").valid, true);

  const misreportedVoice = { name: "voice-note-1700000000.webm", type: "video/webm", size: 2048 };
  assert.equal(resolveNormalizedMime(misreportedVoice), "audio/webm");
  assert.equal(detectMediaKind(misreportedVoice), "audio");
  assert.equal(validateMediaUpload(misreportedVoice, "audio").valid, true);

  const regularVideo = { name: "clip-demo.webm", type: "", size: 4096 };
  assert.equal(resolveNormalizedMime(regularVideo), "video/webm");
  assert.equal(detectMediaKind(regularVideo), "video");
  assert.equal(validateMediaUpload(regularVideo, "video").valid, true);

  for (const mime of ["audio/x-m4a", "audio/opus", "audio/mp3", "audio/x-wav", "audio/x-aac"]) {
    const file = { name: "recording.bin", type: mime, size: 1024 };
    assert.equal(detectMediaKind(file), "audio", `${mime} should detect as audio`);
    assert.equal(validateMediaUpload(file, "audio").valid, true, `${mime} should pass audio validation`);
  }
});

test("migration 0048 enforces admin boundaries, all 8 Builder Pro handles, and voice storage MIME types", () => {
  const migrationPath = path.resolve(
    process.cwd(),
    "drizzle/migrations/0048_admin_bootstrap_builder_pro_cohort_and_voice_hardening.sql",
  );
  const sql = fs.readFileSync(migrationPath, "utf8");

  for (const member of BUILDER_PRO_TEST_COHORT) {
    assert.ok(
      sql.includes(`'${member.username}'`),
      `Migration 0048 must reference cohort handle '${member.username}'`,
    );
  }

  assert.match(sql, /guard_profiles_privilege_boundaries/);
  assert.match(sql, /dm-attachments/);
  assert.match(sql, /hub-attachments/);
  assert.match(sql, /audio\/webm/);
  assert.match(sql, /audio\/mp4/);
  assert.doesNotMatch(sql, /USING\s*\(\s*true\s*\)/i);
});
