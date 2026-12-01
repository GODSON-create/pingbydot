/**
 * Ping by DOT — Voice Note Recording & MIME Negotiation Utilities
 *
 * Negotiates supported MediaRecorder formats cleanly across Chrome, Android WebView,
 * Safari/iOS WebKit, and Firefox (`audio/webm;codecs=opus`, `audio/mp4`, `audio/ogg`),
 * maps microphone hardware/permission failures clearly, and builds valid audio `File`s.
 */

export const VOICE_NOTE_MAX_DURATION_SEC = 180;
/** Speech-grade Opus target bitrate (32 kbps ≈ 4 KB/s — crisp voice at ~75% lower bandwidth). */
export const VOICE_NOTE_TARGET_BITRATE_BPS = 32_000;

export const VOICE_NOTE_TIMESLICE_MS = 250;

export function buildMediaRecorderOptions(
  negotiated: NegotiatedVoiceFormat | null,
): MediaRecorderOptions {
  return {
    ...(negotiated ? { mimeType: negotiated.recorderMimeType } : {}),
    audioBitsPerSecond: VOICE_NOTE_TARGET_BITRATE_BPS,
  };
}

export const PREFERRED_VOICE_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/aac",
] as const;

export interface NegotiatedVoiceFormat {
  recorderMimeType: string;
  baseMimeType: string;
  extension: "webm" | "m4a" | "ogg" | "aac";
}

export function isVoiceRecordingSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

/**
 * Normalizes any MediaRecorder-reported MIME string into a canonical `audio/*`
 * MIME type accepted by Ping Shield and Supabase Storage buckets.
 */
export function normalizeRecordedAudioMime(
  recorderMimeType: string | undefined,
  negotiated: NegotiatedVoiceFormat | null,
): { mimeType: string; extension: "webm" | "m4a" | "ogg" | "aac" } {
  const candidate = (recorderMimeType || negotiated?.baseMimeType || "audio/webm")
    .split(";")[0]
    ?.trim()
    .toLowerCase();

  let mimeType: string;
  switch (candidate) {
    case "video/webm":
    case "audio/webm":
      mimeType = "audio/webm";
      break;
    case "video/mp4":
    case "audio/mp4":
    case "audio/x-m4a":
    case "audio/m4a":
    case "audio/mp4a-latm":
      mimeType = "audio/mp4";
      break;
    case "audio/ogg":
    case "application/ogg":
    case "audio/opus":
      mimeType = "audio/ogg";
      break;
    case "audio/aac":
    case "audio/x-aac":
      mimeType = "audio/aac";
      break;
    case "audio/mpeg":
    case "audio/mp3":
      mimeType = "audio/mpeg";
      break;
    case "audio/wav":
    case "audio/x-wav":
    case "audio/wave":
      mimeType = "audio/wav";
      break;
    default:
      mimeType = negotiated?.baseMimeType || "audio/webm";
      break;
  }

  const extension: "webm" | "m4a" | "ogg" | "aac" =
    mimeType === "audio/mp4"
      ? "m4a"
      : mimeType === "audio/ogg"
        ? "ogg"
        : mimeType === "audio/aac"
          ? "aac"
          : "webm";

  return { mimeType, extension };
}

/**
 * Selects the highest-priority audio MIME type supported by the current runtime's
 * `MediaRecorder`. Returns `null` when `MediaRecorder` is unavailable or none of the
 * candidate formats are reported as supported.
 */
export function selectSupportedAudioMimeType(
  mediaRecorderCtor:
    Pick<typeof MediaRecorder, "isTypeSupported"> | undefined = typeof MediaRecorder !== "undefined"
    ? MediaRecorder
    : undefined,
): NegotiatedVoiceFormat | null {
  if (!mediaRecorderCtor || typeof mediaRecorderCtor.isTypeSupported !== "function") {
    return null;
  }

  for (const candidate of PREFERRED_VOICE_MIME_TYPES) {
    try {
      if (mediaRecorderCtor.isTypeSupported(candidate)) {
        const normalized = normalizeRecordedAudioMime(candidate, null);
        return {
          recorderMimeType: candidate,
          baseMimeType: normalized.mimeType,
          extension: normalized.extension,
        };
      }
    } catch {
      // Ignore browser-specific isTypeSupported exceptions
    }
  }

  return null;
}

/**
 * Instantiates a `MediaRecorder` resiliently across Chrome, Android WebView,
 * Firefox, and iOS/Safari WebKit (which can reject `audioBitsPerSecond` or specific
 * codec strings with `NotSupportedError`).
 */
export function createSafeMediaRecorder(
  stream: MediaStream,
  negotiated: NegotiatedVoiceFormat | null,
  MediaRecorderCtor: typeof MediaRecorder = MediaRecorder,
): MediaRecorder {
  const attempts: Array<MediaRecorderOptions | undefined> = [
    buildMediaRecorderOptions(negotiated),
    ...(negotiated ? [{ mimeType: negotiated.recorderMimeType }] : []),
    undefined,
  ];

  let lastError: unknown;
  for (const options of attempts) {
    try {
      return options ? new MediaRecorderCtor(stream, options) : new MediaRecorderCtor(stream);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Voice recording format is not supported on this device.");
}

export function formatVoiceDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function formatMicrophoneError(err: unknown): string {
  const name = err instanceof Error ? err.name : String((err as { name?: unknown })?.name ?? "");
  const message =
    err instanceof Error ? err.message : String((err as { message?: unknown })?.message ?? "");

  if (
    name === "NotAllowedError" ||
    name === "PermissionDeniedError" ||
    /denied|notallowed|permission/i.test(message)
  ) {
    return "Microphone permission denied. Allow microphone access in your browser or device Settings.";
  }

  if (
    name === "NotFoundError" ||
    name === "DevicesNotFoundError" ||
    /no microphone|requested device not found|notfound/i.test(message)
  ) {
    return "No microphone was detected on this device.";
  }

  if (
    name === "NotReadableError" ||
    name === "TrackStartError" ||
    name === "AbortError" ||
    /busy|in use|interrupted/i.test(message)
  ) {
    return "Microphone is busy or interrupted by another app. Close other audio apps and retry.";
  }

  if (name === "NotSupportedError" || /unsupported|mediarecorder/i.test(message)) {
    return "Voice recording format is not supported on this device.";
  }

  return message || "Couldn't access microphone.";
}

export function buildVoiceNoteFile(
  chunks: BlobPart[],
  recorderMimeType: string | undefined,
  negotiated: NegotiatedVoiceFormat | null,
): { file: File; mimeType: string } | { error: string } {
  const { mimeType, extension } = normalizeRecordedAudioMime(recorderMimeType, negotiated);
  const blob = new Blob(chunks, { type: mimeType });
  if (blob.size <= 0) {
    return { error: "Recording was empty (0 bytes). Speak clearly and try again." };
  }

  const file = new File([blob], `voice-note-${Date.now()}.${extension}`, {
    type: mimeType,
    lastModified: Date.now(),
  });
  return { file, mimeType };
}
