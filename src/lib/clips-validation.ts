/**
 * Pure Clips Upload Configuration & Validation Helpers
 *
 * Zero framework or Supabase dependencies so validation runs identically
 * in browser, SSR, and pure Node unit tests.
 */

/** Matches DB CHECK constraint `duration_sec BETWEEN 1 AND 180` in migration 0034. */
export const MAX_CLIP_DURATION_SEC = 180;
export const MAX_CLIP_SIZE_BYTES = 50 * 1024 * 1024;
export const ALLOWED_CLIP_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
] as const;
export const ALLOWED_CLIP_EXTENSIONS = [".mp4", ".webm", ".mov", ".m4v"] as const;

export interface ClipsFeatureConfig {
  clips_enabled: boolean;
  clips_uploads_enabled: boolean;
  clips_preview_enabled: boolean;
}

export interface ClipsUploadConfig extends ClipsFeatureConfig {
  maxSizeBytes: number;
  maxSizeMb: number;
  maxDurationSec: number;
  allowedMimeTypes: readonly string[];
  allowedExtensions: readonly string[];
}

function resolveClipsEnv(
  envOverride?: Record<string, string | undefined>,
): Record<string, string | undefined> {
  if (envOverride) return envOverride;
  const processEnv =
    typeof process !== "undefined" && process?.env
      ? (process.env as Record<string, string | undefined>)
      : {};
  const viteEnv =
    typeof import.meta !== "undefined"
      ? ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {})
      : {};
  return { ...processEnv, ...viteEnv };
}

function parseBoolDefaultTrue(value: string | undefined): boolean {
  if (value === undefined || value === null) return true;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === "false" || normalized === "0" || normalized === "off") return false;
  return true;
}

/**
 * Returns Clips feature configuration with artificial locks removed (`true` by default).
 * Emergency env kill-switches (`VITE_CLIPS_ENABLED=false`, etc.) are still honored if explicitly set.
 */
export function getClipsFeatureConfig(
  envOverride?: Record<string, string | undefined>,
): ClipsFeatureConfig {
  const env = resolveClipsEnv(envOverride);
  return {
    clips_enabled: parseBoolDefaultTrue(
      env["VITE_CLIPS_ENABLED"] ?? env["VITE_FLAG_CLIPS_ENABLED"],
    ),
    clips_uploads_enabled: parseBoolDefaultTrue(
      env["VITE_CLIPS_UPLOADS_ENABLED"] ?? env["VITE_FLAG_CLIPS_UPLOADS_ENABLED"],
    ),
    clips_preview_enabled: parseBoolDefaultTrue(
      env["VITE_CLIPS_PREVIEW_ENABLED"] ?? env["VITE_FLAG_CLIPS_PREVIEW_ENABLED"],
    ),
  };
}

/**
 * Returns configurable Clips upload constraints (respecting optional
 * `VITE_CLIPS_MAX_SIZE_MB` and `VITE_CLIPS_MAX_DURATION_SEC` env overrides while
 * never exceeding DB/Storage caps).
 */
export function getClipsUploadConfig(
  envOverride?: Record<string, string | undefined>,
): ClipsUploadConfig {
  const env = resolveClipsEnv(envOverride);
  const features = getClipsFeatureConfig(env);

  const rawMaxMb = Number(env["VITE_CLIPS_MAX_SIZE_MB"] ?? "");
  const maxSizeMb =
    Number.isFinite(rawMaxMb) && rawMaxMb >= 5 && rawMaxMb <= 200
      ? Math.round(rawMaxMb)
      : Math.round(MAX_CLIP_SIZE_BYTES / (1024 * 1024));

  const rawMaxDur = Number(env["VITE_CLIPS_MAX_DURATION_SEC"] ?? "");
  const maxDurationSec =
    Number.isFinite(rawMaxDur) && rawMaxDur >= 15 && rawMaxDur <= MAX_CLIP_DURATION_SEC
      ? Math.round(rawMaxDur)
      : MAX_CLIP_DURATION_SEC;

  return {
    ...features,
    maxSizeBytes: maxSizeMb * 1024 * 1024,
    maxSizeMb,
    maxDurationSec,
    allowedMimeTypes: ALLOWED_CLIP_MIME_TYPES,
    allowedExtensions: ALLOWED_CLIP_EXTENSIONS,
  };
}

/**
 * Pure validator for Clip video files before upload or publish.
 * Returns explicit user-facing reasons for empty, unsupported, oversized, or overly long clips.
 */
export function validateClipVideoFile(
  file: { name: string; type: string; size: number; durationSec?: number | null },
  config: Pick<
    ClipsUploadConfig,
    "maxSizeBytes" | "maxSizeMb" | "maxDurationSec" | "allowedMimeTypes" | "allowedExtensions"
  > = getClipsUploadConfig(),
): { valid: boolean; error?: string } {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: "Selected video file is empty. Choose a valid video clip." };
  }

  const normalizedType = (file.type || "").trim().toLowerCase();
  const lowerName = (file.name || "").trim().toLowerCase();
  const hasAllowedMime =
    normalizedType.length > 0 && config.allowedMimeTypes.includes(normalizedType);
  const hasAllowedExt = config.allowedExtensions.some((ext) => lowerName.endsWith(ext));

  if (!hasAllowedMime && !hasAllowedExt) {
    return {
      valid: false,
      error: "Unsupported video format. Upload an MP4, WebM, MOV, or M4V video clip.",
    };
  }

  if (file.size > config.maxSizeBytes) {
    return {
      valid: false,
      error: `Clip videos must be ${config.maxSizeMb} MB or smaller.`,
    };
  }

  if (typeof file.durationSec === "number" && Number.isFinite(file.durationSec)) {
    if (file.durationSec <= 0) {
      return {
        valid: false,
        error: "Clip duration must be greater than 0 seconds.",
      };
    }
    if (file.durationSec > config.maxDurationSec) {
      return {
        valid: false,
        error: `Clips must be ${config.maxDurationSec} seconds or shorter.`,
      };
    }
  }

  return { valid: true };
}
