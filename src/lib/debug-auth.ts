/**
 * Diagnostic utility for inspecting Supabase Auth configuration (including
 * Google OAuth provider & secret presence) and auditing Supabase Storage
 * buckets and Row-Level Security (RLS) policies for Clips video storage.
 *
 * Security notes:
 * - Never prints, returns, or forwards raw API keys, JWTs, or OAuth secrets.
 * - All secret checks report boolean presence only (`present: boolean`).
 * - URL inputs are validated to HTTPS (or localhost dev) and block private/metadata IPs.
 */

import {
  extractSupabaseProjectRef,
  isPrivilegedSupabaseKey,
  resolvePublicSupabaseConfig,
} from "./supabase-public-config";

export type GoogleOAuthDiagnosisStatus =
  "configured" | "missing_oauth_secret" | "provider_disabled" | "unreachable" | "misconfigured_env";

export interface AuthProviderSecretPresence {
  provider: string;
  enabledInSettings: boolean | null;
  clientIdConfigured: boolean | null;
  secretConfigured: boolean | null;
  source: "gotrue_settings_and_probe" | "management_api" | "unavailable";
}

export interface GoTrueAuthSettingsSummary {
  disableSignup: boolean | null;
  mailerAutoconfirm: boolean | null;
  phoneAutoconfirm: boolean | null;
  samlEnabled: boolean | null;
  externalProviders: Record<string, boolean>;
}

export interface GoogleAuthorizeProbeResult {
  status: number | null;
  okRedirectToGoogle: boolean;
  missingOAuthSecret: boolean;
  providerDisabled: boolean;
  redirectHost: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface SupabaseAuthDiagnosticReport {
  timestamp: string;
  projectRef: string | null;
  supabaseOrigin: string | null;
  googleStatus: GoogleOAuthDiagnosisStatus;
  summary: string;
  remediation: string[];
  settings: GoTrueAuthSettingsSummary | null;
  googleAuthorizeProbe: GoogleAuthorizeProbeResult | null;
  providerSecrets: AuthProviderSecretPresence[];
  managementApiChecked: boolean;
  errors: string[];
}

export interface StorageBucketPolicySpec {
  policyName: string;
  operation: "SELECT" | "INSERT" | "UPDATE" | "DELETE";
  role: "authenticated" | "anon" | "public";
  constraintSummary: string;
  migrationSource: string;
}

export interface StorageBucketCatalogEntry {
  id: string;
  visibility: "public" | "private";
  fileSizeLimitBytes: number;
  allowedMimeGroups: string[];
  pathConvention: string;
  usedBy: string[];
  policies: StorageBucketPolicySpec[];
}

export interface LiveStorageBucketInfo {
  id: string;
  name: string;
  public: boolean;
  fileSizeLimit: number | null;
  allowedMimeTypes: string[] | null;
}

export interface ClipsBucketConstraintRecommendation {
  constraint: string;
  rationale: string;
  sqlPreview: string;
}

export interface SupabaseStorageDiagnosticReport {
  timestamp: string;
  projectRef: string | null;
  clipsBucketExistsLive: boolean | null;
  clipsBucketDefinedInMigrations: boolean;
  activeClipsStorageBucket: "clips";
  legacyFallbackBucket: "media";
  liveBucketsVisible: LiveStorageBucketInfo[];
  liveProbeNote: string;
  migrationBuckets: StorageBucketCatalogEntry[];
  clipsSecurityConstraints: ClipsBucketConstraintRecommendation[];
}

export interface DiagnosticLogger {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export interface DiagnoseAuthOptions {
  supabaseUrl?: string;
  publishableKey?: string;
  /** Optional server-only Supabase Management API PAT (never pass in browser code). */
  managementAccessToken?: string;
  /** Optional server-only service-role key for listing private storage buckets. */
  serviceRoleKey?: string;
  /** Optional redirect URI used for the non-interactive authorize probe. */
  probeRedirectTo?: string;
  fetchImpl?: typeof fetch;
  logger?: DiagnosticLogger;
  silent?: boolean;
}

const DEFAULT_LOGGER: DiagnosticLogger = {
  info: (...args) => console.info(...args),
  warn: (...args) => console.warn(...args),
  error: (...args) => console.error(...args),
};

const PRIVATE_OR_METADATA_HOST_PATTERNS: RegExp[] = [
  /^169\.254\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^\[?fe80:/i,
  /^\[?fc/i,
  /^\[?fd/i,
];

/**
 * Canonical catalog of all Supabase Storage buckets and RLS policies defined
 * across Ping's database migrations (0021, 0027, 0036, 0037, 0038, 0041, 0045, 0046).
 */
export const STORAGE_BUCKET_RLS_CATALOG: readonly StorageBucketCatalogEntry[] = [
  {
    id: "clips",
    visibility: "public",
    fileSizeLimitBytes: 52_428_800,
    allowedMimeGroups: [
      "video/mp4, video/webm, video/quicktime, video/x-m4v",
      "image/jpeg, image/webp, image/png (Clip posters)",
    ],
    pathConvention: "{auth.uid()}/clips/{unique_filename} & {auth.uid()}/clips/posters/{file}",
    usedBy: ["Ping Clips persistent short-form videos & posters"],
    policies: [
      {
        policyName: "Clips owners read own objects",
        operation: "SELECT",
        role: "authenticated",
        constraintSummary:
          "bucket_id = 'clips' AND (storage.foldername(name))[1] = auth.uid()::text (blocks bucket-wide scraping while public CDN serves published URLs)",
        migrationSource: "0046_provision_clips_storage_bucket_and_rls.sql",
      },
      {
        policyName: "Clips owners upload own videos",
        operation: "INSERT",
        role: "authenticated",
        constraintSummary:
          "bucket_id = 'clips' AND (storage.foldername(name))[1] = auth.uid()::text",
        migrationSource: "0046_provision_clips_storage_bucket_and_rls.sql",
      },
      {
        policyName: "Clips owners update own videos",
        operation: "UPDATE",
        role: "authenticated",
        constraintSummary:
          "bucket_id = 'clips' AND (storage.foldername(name))[1] = auth.uid()::text (both USING and WITH CHECK)",
        migrationSource: "0046_provision_clips_storage_bucket_and_rls.sql",
      },
      {
        policyName: "Clips owners delete own videos",
        operation: "DELETE",
        role: "authenticated",
        constraintSummary:
          "bucket_id = 'clips' AND (storage.foldername(name))[1] = auth.uid()::text",
        migrationSource: "0046_provision_clips_storage_bucket_and_rls.sql",
      },
    ],
  },
  {
    id: "media",
    visibility: "public",
    fileSizeLimitBytes: 52_428_800,
    allowedMimeGroups: [
      "image/jpeg, png, webp, gif, heic, heif",
      "video/mp4, webm, quicktime, x-m4v (0045)",
      "audio/webm, mp4, x-m4a, m4a, mpeg, ogg, wav, aac",
      "application/pdf, office docs, text/plain, csv, zip",
    ],
    pathConvention: "{auth.uid()}/{kind}/{unique_filename} (Clips use {auth.uid()}/clips/...)",
    usedBy: ["Public profiles", "Pings", "Clips", "Signals", "Public Moments"],
    policies: [
      {
        policyName: "Users read own media",
        operation: "SELECT",
        role: "authenticated",
        constraintSummary:
          "bucket_id = 'media' AND (storage.foldername(name))[1] = auth.uid()::text (blocks bucket-wide listing while public CDN URLs serve published assets)",
        migrationSource: "0038_stage2_storage_buckets_rls_and_media_assets.sql",
      },
      {
        policyName: "Users upload own media",
        operation: "INSERT",
        role: "authenticated",
        constraintSummary:
          "bucket_id = 'media' AND (storage.foldername(name))[1] = auth.uid()::text",
        migrationSource: "0038_stage2_storage_buckets_rls_and_media_assets.sql",
      },
      {
        policyName: "Users update own media",
        operation: "UPDATE",
        role: "authenticated",
        constraintSummary:
          "bucket_id = 'media' AND (storage.foldername(name))[1] = auth.uid()::text (both USING and WITH CHECK)",
        migrationSource: "0038_stage2_storage_buckets_rls_and_media_assets.sql",
      },
      {
        policyName: "Users delete own media",
        operation: "DELETE",
        role: "authenticated",
        constraintSummary:
          "bucket_id = 'media' AND (storage.foldername(name))[1] = auth.uid()::text",
        migrationSource: "0038_stage2_storage_buckets_rls_and_media_assets.sql",
      },
    ],
  },
  {
    id: "dm-attachments",
    visibility: "private",
    fileSizeLimitBytes: 52_428_800,
    allowedMimeGroups: ["images", "videos", "audio/voice notes", "documents"],
    pathConvention: "{conversation_id}/{sender_user_id}/{unique_filename}",
    usedBy: ["Direct Messages", "Group Chat media & voice notes"],
    policies: [
      {
        policyName: "DM conversation participants read signed files",
        operation: "SELECT",
        role: "authenticated",
        constraintSummary:
          "Caller must be an active (non-hidden) conversation_members participant for folder[1] (short-lived signed URLs)",
        migrationSource: "0027 / 0036_storage_buckets_dm_rls_and_voice_preview.sql",
      },
      {
        policyName: "DM uploaders manage own files",
        operation: "INSERT",
        role: "authenticated",
        constraintSummary:
          "folder[2] = auth.uid(), active member of accepted/unblocked conversation folder[1], respects only_admins_can_post",
        migrationSource: "0037_stage1_messaging_privacy_and_security_hardening.sql",
      },
      {
        policyName: "DM uploaders update own files",
        operation: "UPDATE",
        role: "authenticated",
        constraintSummary:
          "folder[2] = auth.uid(), active member of accepted/unblocked conversation folder[1]",
        migrationSource: "0037_stage1_messaging_privacy_and_security_hardening.sql",
      },
      {
        policyName: "DM uploaders delete own files",
        operation: "DELETE",
        role: "authenticated",
        constraintSummary: "Uploader owns folder prefix matching auth.uid()",
        migrationSource: "0027 / 0036_storage_buckets_dm_rls_and_voice_preview.sql",
      },
    ],
  },
  {
    id: "hub-attachments",
    visibility: "private",
    fileSizeLimitBytes: 52_428_800,
    allowedMimeGroups: ["images", "videos", "audio", "documents"],
    pathConvention: "{hub_id}/{sender_user_id}/{unique_filename}",
    usedBy: ["Hub chat attachments", "Hub forum media"],
    policies: [
      {
        policyName: "Hub attachments readable by authorized viewers",
        operation: "SELECT",
        role: "authenticated",
        constraintSummary:
          "Hub folder[1] is not hidden AND (hub.access = 'public' OR caller is active hub_member)",
        migrationSource: "0038_stage2_storage_buckets_rls_and_media_assets.sql",
      },
      {
        policyName: "Public hub attachments readable by anon",
        operation: "SELECT",
        role: "anon",
        constraintSummary:
          "Public non-hidden hubs only, excluding objects pending deletion in media_deletion_queue",
        migrationSource: "0041_stage2_phase2_security_reliability_and_retention.sql",
      },
      {
        policyName: "Active hub members upload/update own hub attachments",
        operation: "INSERT",
        role: "authenticated",
        constraintSummary: "folder[2] = auth.uid() AND active member of non-hidden hub folder[1]",
        migrationSource: "0038_stage2_storage_buckets_rls_and_media_assets.sql",
      },
      {
        policyName: "Hub uploaders or staff delete hub attachments",
        operation: "DELETE",
        role: "authenticated",
        constraintSummary:
          "Active hub member who uploaded folder[2] OR holds hub role owner/admin/moderator",
        migrationSource: "0038_stage2_storage_buckets_rls_and_media_assets.sql",
      },
    ],
  },
  {
    id: "private-moments",
    visibility: "private",
    fileSizeLimitBytes: 52_428_800,
    allowedMimeGroups: ["images", "video/mp4, webm, quicktime"],
    pathConvention: "{author_id}/{followers|close_circle|hub}/{scope_id}/{unique_filename}",
    usedBy: ["Restricted Moments (followers, close_circle, hub)"],
    policies: [
      {
        policyName: "Authorized audience reads private moments",
        operation: "SELECT",
        role: "authenticated",
        constraintSummary:
          "Delegates to SECURITY DEFINER public.can_access_private_moment_object(name) enforcing audience, expiry/highlights, and user_blocks",
        migrationSource: "0038_stage2_storage_buckets_rls_and_media_assets.sql",
      },
      {
        policyName: "Authors upload/update/delete own restricted moments",
        operation: "INSERT",
        role: "authenticated",
        constraintSummary:
          "folder[1] = auth.uid(), valid audience folder[2], and active hub membership when folder[2] = 'hub'",
        migrationSource: "0038_stage2_storage_buckets_rls_and_media_assets.sql",
      },
    ],
  },
];

/**
 * Security constraints required for secure Clips video storage and retrieval
 * (whether storing public Clips under 'media' or provisioning a dedicated 'clips' bucket).
 */
export const RECOMMENDED_CLIPS_BUCKET_CONSTRAINTS: readonly ClipsBucketConstraintRecommendation[] =
  [
    {
      constraint: "Strict video & poster MIME allowlist + 50 MB size cap",
      rationale:
        "Prevents HTML/SVG/script polyglots or oversized payload abuse from being uploaded to a video bucket.",
      sqlPreview:
        "file_size_limit = 52428800, allowed_mime_types = ARRAY['video/mp4','video/webm','video/quicktime','video/x-m4v','image/jpeg','image/webp','image/png']",
    },
    {
      constraint: "Owner-prefixed INSERT / UPDATE / DELETE RLS policies",
      rationale:
        "Ensures authenticated users can only upload, replace, or delete objects under their own `{auth.uid()}/...` folder prefix, preventing cross-user overwrite or deletion.",
      sqlPreview:
        "bucket_id = 'clips' AND (storage.foldername(name))[1] = (select auth.uid())::text",
    },
    {
      constraint:
        "Audience-aware private retrieval for followers-only Clips (or private bucket + signed URLs)",
      rationale:
        "A public bucket exposes CDN URLs to anyone holding the link; followers-only Clips should live in a private bucket (or use a SECURITY DEFINER helper checking `ping_clips.visibility`, `hidden_at IS NULL`, `follows`, and `user_blocks`) with short-lived signed URLs.",
      sqlPreview:
        "bucket_id = 'clips' AND public.can_access_clip_object(name) AND NOT public.is_storage_object_pending_deletion('clips', name)",
    },
    {
      constraint: "Disable anonymous bucket listing (`SELECT` on `storage.objects`)",
      rationale:
        "Prevents attackers from enumerating all user video keys via Storage list APIs; allow listing only for the owner's own folder prefix.",
      sqlPreview:
        "FOR SELECT TO authenticated USING (bucket_id = 'clips' AND (storage.foldername(name))[1] = (select auth.uid())::text)",
    },
    {
      constraint: "Orphan & deleted Clip storage cleanup via `media_deletion_queue`",
      rationale:
        "Already enforced in Migration 0045 for `ping_clips` deletions in the `media` bucket; mirror the same trigger if migrating Clips into a dedicated `clips` bucket.",
      sqlPreview: "trg_ping_clips_enqueue_media_cleanup AFTER DELETE ON public.ping_clips",
    },
  ];

export function validateSupabaseDiagnosticUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isLocalhost = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocalhost)) {
      return null;
    }
    if (!isLocalhost && PRIVATE_OR_METADATA_HOST_PATTERNS.some((pattern) => pattern.test(host))) {
      return null;
    }
    return `${parsed.origin}`;
  } catch {
    return null;
  }
}

/**
 * Parses Supabase GoTrue `/auth/v1/settings` JSON payload without exposing any sensitive fields.
 */
export function parseGoTrueAuthSettings(payload: unknown): GoTrueAuthSettingsSummary | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const rawExternal =
    record["external"] && typeof record["external"] === "object"
      ? (record["external"] as Record<string, unknown>)
      : {};

  const externalProviders: Record<string, boolean> = {};
  for (const [provider, enabled] of Object.entries(rawExternal)) {
    if (typeof enabled === "boolean") {
      externalProviders[provider] = enabled;
    }
  }

  return {
    disableSignup: typeof record["disable_signup"] === "boolean" ? record["disable_signup"] : null,
    mailerAutoconfirm:
      typeof record["mailer_autoconfirm"] === "boolean" ? record["mailer_autoconfirm"] : null,
    phoneAutoconfirm:
      typeof record["phone_autoconfirm"] === "boolean" ? record["phone_autoconfirm"] : null,
    samlEnabled: typeof record["saml_enabled"] === "boolean" ? record["saml_enabled"] : null,
    externalProviders,
  };
}

/**
 * Classifies a non-interactive response from `/auth/v1/authorize?provider=google`.
 */
export function classifyGoogleAuthorizeProbe(
  status: number,
  locationHeader: string | null,
  bodyText: string,
): GoogleAuthorizeProbeResult {
  let redirectHost: string | null = null;
  let okRedirectToGoogle = false;

  if (status >= 300 && status < 400 && locationHeader) {
    try {
      const target = new URL(locationHeader);
      redirectHost = target.hostname.toLowerCase();
      okRedirectToGoogle =
        redirectHost === "accounts.google.com" || redirectHost.endsWith(".google.com");
    } catch {
      redirectHost = null;
    }
  }

  let errorCode: string | null = null;
  let errorMessage: string | null = null;
  if (bodyText) {
    try {
      const parsed = JSON.parse(bodyText) as Record<string, unknown>;
      errorCode =
        typeof parsed["error_code"] === "string"
          ? parsed["error_code"]
          : typeof parsed["error"] === "string"
            ? parsed["error"]
            : null;
      errorMessage =
        typeof parsed["msg"] === "string"
          ? parsed["msg"]
          : typeof parsed["error_description"] === "string"
            ? parsed["error_description"]
            : typeof parsed["message"] === "string"
              ? parsed["message"]
              : null;
    } catch {
      errorMessage = bodyText.slice(0, 200);
    }
  }

  const combined = `${errorCode ?? ""} ${errorMessage ?? ""}`.toLowerCase();
  const missingOAuthSecret =
    /missing oauth secret|missing client secret|unsupported provider.*secret/i.test(combined);
  const providerDisabled =
    !missingOAuthSecret &&
    /provider is not enabled|unsupported provider|provider.*disabled/i.test(combined);

  return {
    status,
    okRedirectToGoogle,
    missingOAuthSecret,
    providerDisabled,
    redirectHost,
    errorCode,
    errorMessage,
  };
}

/**
 * Extracts strictly boolean OAuth secret presence flags from a Supabase
 * Management API `/v1/projects/{ref}/config/auth` payload — never retaining secret values.
 */
export function redactAuthConfigSecrets(
  managementPayload: unknown,
  providers: readonly string[] = ["google", "apple", "github", "discord"],
): AuthProviderSecretPresence[] {
  if (!managementPayload || typeof managementPayload !== "object") return [];
  const record = managementPayload as Record<string, unknown>;

  return providers.map((provider) => {
    const enabledVal = record[`external_${provider}_enabled`];
    const clientIdVal = record[`external_${provider}_client_id`];
    const secretVal = record[`external_${provider}_secret`];

    return {
      provider,
      enabledInSettings: typeof enabledVal === "boolean" ? enabledVal : null,
      clientIdConfigured: typeof clientIdVal === "string" ? clientIdVal.trim().length > 0 : null,
      secretConfigured: typeof secretVal === "string" ? secretVal.trim().length > 0 : null,
      source: "management_api",
    };
  });
}

function resolveDiagnosticCredentials(options: DiagnoseAuthOptions): {
  supabaseOrigin: string | null;
  projectRef: string | null;
  publishableKey: string | null;
  error: string | null;
} {
  if (options.supabaseUrl && options.publishableKey) {
    if (isPrivilegedSupabaseKey(options.publishableKey)) {
      return {
        supabaseOrigin: null,
        projectRef: null,
        publishableKey: null,
        error: "Refusing to pass a privileged service-role key as publishableKey.",
      };
    }
    const validOrigin = validateSupabaseDiagnosticUrl(options.supabaseUrl);
    if (!validOrigin) {
      return {
        supabaseOrigin: null,
        projectRef: null,
        publishableKey: null,
        error: "Provided supabaseUrl is invalid or blocked by URL safety rules.",
      };
    }
    return {
      supabaseOrigin: validOrigin,
      projectRef: extractSupabaseProjectRef(validOrigin),
      publishableKey: options.publishableKey.trim(),
      error: null,
    };
  }

  try {
    const resolved = resolvePublicSupabaseConfig();
    const validOrigin = validateSupabaseDiagnosticUrl(resolved.url);
    return {
      supabaseOrigin: validOrigin,
      projectRef: resolved.projectRef,
      publishableKey: resolved.publishableKey,
      error: validOrigin ? null : "Resolved Supabase URL failed safety validation.",
    };
  } catch (err) {
    return {
      supabaseOrigin: null,
      projectRef: null,
      publishableKey: null,
      error: err instanceof Error ? err.message : "Supabase configuration missing.",
    };
  }
}

/**
 * Retrieves and logs Supabase Auth configuration settings, verifying whether
 * Google OAuth is enabled and whether OAuth provider secrets are present.
 */
export async function diagnoseSupabaseAuthConfig(
  options: DiagnoseAuthOptions = {},
): Promise<SupabaseAuthDiagnosticReport> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const logger = options.logger ?? DEFAULT_LOGGER;
  const timestamp = new Date().toISOString();
  const errors: string[] = [];

  const creds = resolveDiagnosticCredentials(options);
  if (!creds.supabaseOrigin || !creds.publishableKey) {
    const report: SupabaseAuthDiagnosticReport = {
      timestamp,
      projectRef: creds.projectRef,
      supabaseOrigin: creds.supabaseOrigin,
      googleStatus: "misconfigured_env",
      summary: creds.error ?? "Supabase URL or publishable key is not configured.",
      remediation: [
        "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY on server).",
      ],
      settings: null,
      googleAuthorizeProbe: null,
      providerSecrets: [],
      managementApiChecked: false,
      errors: [creds.error ?? "Missing Supabase configuration."],
    };
    if (!options.silent) {
      logger.error("[debug-auth] Supabase Auth diagnostic failed:", report.summary);
    }
    return report;
  }

  // 1. Fetch public GoTrue Auth settings (/auth/v1/settings)
  let settings: GoTrueAuthSettingsSummary | null = null;
  try {
    const settingsRes = await fetchFn(`${creds.supabaseOrigin}/auth/v1/settings`, {
      method: "GET",
      headers: {
        apikey: creds.publishableKey,
        Accept: "application/json",
      },
    });
    if (!settingsRes.ok) {
      errors.push(`GET /auth/v1/settings returned HTTP ${settingsRes.status}`);
    } else {
      const json = (await settingsRes.json()) as unknown;
      settings = parseGoTrueAuthSettings(json);
    }
  } catch (err) {
    errors.push(
      `Failed fetching /auth/v1/settings: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  // 2. Non-interactive Google OAuth authorize probe to detect missing OAuth secret directly
  let googleAuthorizeProbe: GoogleAuthorizeProbeResult | null = null;
  try {
    const redirectTo = options.probeRedirectTo ?? "https://justping.cv/app/login";
    const probeUrl = `${creds.supabaseOrigin}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
    const probeRes = await fetchFn(probeUrl, {
      method: "GET",
      redirect: "manual",
      headers: {
        apikey: creds.publishableKey,
        Accept: "application/json",
      },
    });
    const bodyText = probeRes.status >= 400 ? await probeRes.text().catch(() => "") : "";
    googleAuthorizeProbe = classifyGoogleAuthorizeProbe(
      probeRes.status,
      probeRes.headers.get("location"),
      bodyText,
    );
  } catch (err) {
    errors.push(
      `Google OAuth authorize probe failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  // 3. Optional server-only Management API check (boolean secret presence only)
  const isServerRuntime = typeof window === "undefined" && typeof process !== "undefined";
  const managementToken =
    options.managementAccessToken ??
    (isServerRuntime ? process.env["SUPABASE_ACCESS_TOKEN"] : undefined);

  let managementApiChecked = false;
  let providerSecrets: AuthProviderSecretPresence[] = [];

  if (managementToken && creds.projectRef && isServerRuntime) {
    try {
      const mgmtRes = await fetchFn(
        `https://api.supabase.com/v1/projects/${encodeURIComponent(creds.projectRef)}/config/auth`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${managementToken}`,
            Accept: "application/json",
          },
        },
      );
      if (mgmtRes.ok) {
        const mgmtJson = (await mgmtRes.json()) as unknown;
        providerSecrets = redactAuthConfigSecrets(mgmtJson);
        managementApiChecked = true;
      } else {
        errors.push(`Management API auth config returned HTTP ${mgmtRes.status}`);
      }
    } catch (err) {
      errors.push(
        `Management API auth config check failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  if (providerSecrets.length === 0) {
    const googleEnabled = settings?.externalProviders["google"] ?? null;
    const googleSecretPresent = googleAuthorizeProbe
      ? googleAuthorizeProbe.okRedirectToGoogle
        ? true
        : googleAuthorizeProbe.missingOAuthSecret
          ? false
          : null
      : null;

    providerSecrets = [
      {
        provider: "google",
        enabledInSettings: googleEnabled,
        clientIdConfigured: googleAuthorizeProbe?.okRedirectToGoogle ? true : null,
        secretConfigured: googleSecretPresent,
        source: settings || googleAuthorizeProbe ? "gotrue_settings_and_probe" : "unavailable",
      },
    ];
  }

  // 4. Determine root cause diagnosis
  const googleMgmt = providerSecrets.find((p) => p.provider === "google");
  let googleStatus: GoogleOAuthDiagnosisStatus = "unreachable";
  let summary = "Unable to verify Google OAuth provider configuration.";
  const remediation: string[] = [];

  if (googleAuthorizeProbe?.missingOAuthSecret || googleMgmt?.secretConfigured === false) {
    googleStatus = "missing_oauth_secret";
    summary =
      "Google OAuth is failing because the Supabase project is missing the Google OAuth Client Secret (or Client ID) in Authentication -> Providers -> Google.";
    remediation.push(
      `Open Supabase Dashboard for project '${creds.projectRef ?? "unknown"}' -> Authentication -> Providers -> Google and enter your Google OAuth Client ID and Client Secret.`,
      `In Google Cloud Console -> Credentials -> OAuth 2.0 Client IDs, add authorized redirect URI: ${creds.supabaseOrigin}/auth/v1/callback`,
      "In Supabase Authentication -> URL Configuration, allow https://justping.cv/app/**, https://www.justping.cv/app/**, and pingbydot://login.",
    );
  } else if (
    googleAuthorizeProbe?.providerDisabled ||
    settings?.externalProviders["google"] === false
  ) {
    googleStatus = "provider_disabled";
    summary = "Google OAuth provider is currently disabled in Supabase Auth settings.";
    remediation.push(
      `Enable the Google provider in Supabase Dashboard (${creds.projectRef ?? "unknown"}) -> Authentication -> Providers -> Google and configure its Client ID & Client Secret.`,
    );
  } else if (
    googleAuthorizeProbe?.okRedirectToGoogle ||
    (settings?.externalProviders["google"] === true && googleMgmt?.secretConfigured === true)
  ) {
    googleStatus = "configured";
    summary =
      "Google OAuth is enabled and redirects to Google Accounts (Client ID & Secret present on Supabase).";
  }

  const report: SupabaseAuthDiagnosticReport = {
    timestamp,
    projectRef: creds.projectRef,
    supabaseOrigin: creds.supabaseOrigin,
    googleStatus,
    summary,
    remediation,
    settings,
    googleAuthorizeProbe,
    providerSecrets,
    managementApiChecked,
    errors,
  };

  if (!options.silent) {
    logger.info("[debug-auth] Supabase Auth Configuration Report:", {
      projectRef: report.projectRef,
      supabaseOrigin: report.supabaseOrigin,
      googleStatus: report.googleStatus,
      summary: report.summary,
      externalProviders: report.settings?.externalProviders ?? null,
      providerSecrets: report.providerSecrets,
      authorizeProbe: report.googleAuthorizeProbe,
      managementApiChecked: report.managementApiChecked,
    });
    if (report.remediation.length > 0) {
      logger.warn("[debug-auth] Recommended Google OAuth remediation:", report.remediation);
    }
    if (report.errors.length > 0) {
      logger.warn("[debug-auth] Diagnostic warnings:", report.errors);
    }
  }

  return report;
}

/**
 * Lists visible Supabase Storage buckets (when accessible with current credentials),
 * reports whether a dedicated `'clips'` bucket exists, and returns the audited
 * RLS policy catalog plus required security constraints for Clips video storage.
 */
export async function inspectSupabaseStorageBuckets(
  options: DiagnoseAuthOptions = {},
): Promise<SupabaseStorageDiagnosticReport> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const logger = options.logger ?? DEFAULT_LOGGER;
  const timestamp = new Date().toISOString();
  const creds = resolveDiagnosticCredentials(options);

  const isServerRuntime = typeof window === "undefined" && typeof process !== "undefined";
  const serverServiceKey =
    options.serviceRoleKey ??
    (isServerRuntime ? process.env["SUPABASE_SERVICE_ROLE_KEY"] : undefined);

  const liveBucketsVisible: LiveStorageBucketInfo[] = [];
  let clipsBucketExistsLive: boolean | null = null;
  let liveProbeNote =
    "No live Supabase credentials available; showing migration schema audit only.";

  if (creds.supabaseOrigin && (serverServiceKey || creds.publishableKey)) {
    const authKey = serverServiceKey ?? creds.publishableKey!;
    try {
      const headers: Record<string, string> = {
        apikey: authKey,
        Accept: "application/json",
      };
      if (!authKey.startsWith("sb_")) {
        headers["Authorization"] = `Bearer ${authKey}`;
      }
      const res = await fetchFn(`${creds.supabaseOrigin}/storage/v1/bucket`, {
        method: "GET",
        headers,
      });

      if (res.ok) {
        const rows = (await res.json()) as unknown;
        if (Array.isArray(rows)) {
          for (const row of rows) {
            if (!row || typeof row !== "object") continue;
            const r = row as Record<string, unknown>;
            if (typeof r["id"] !== "string") continue;
            liveBucketsVisible.push({
              id: r["id"],
              name: typeof r["name"] === "string" ? r["name"] : r["id"],
              public: Boolean(r["public"]),
              fileSizeLimit: typeof r["file_size_limit"] === "number" ? r["file_size_limit"] : null,
              allowedMimeTypes: Array.isArray(r["allowed_mime_types"])
                ? r["allowed_mime_types"].filter((m): m is string => typeof m === "string")
                : null,
            });
          }
          clipsBucketExistsLive = liveBucketsVisible.some((b) => b.id === "clips");
          liveProbeNote = serverServiceKey
            ? `Listed ${liveBucketsVisible.length} bucket(s) from live Supabase Storage using server credentials.`
            : liveBucketsVisible.length > 0
              ? `Listed ${liveBucketsVisible.length} publicly visible bucket(s) using publishable key (private buckets require service-role inspection).`
              : "Publishable key cannot enumerate storage.buckets due to RLS; verify in Supabase SQL Editor with `SELECT id, public, file_size_limit, allowed_mime_types FROM storage.buckets;`.";
          if (!serverServiceKey && liveBucketsVisible.length === 0) {
            clipsBucketExistsLive = null;
          }
        }
      } else {
        liveProbeNote = `GET /storage/v1/bucket returned HTTP ${res.status} (expected without service-role credentials due to storage.buckets RLS).`;
      }
    } catch (err) {
      liveProbeNote = `Live bucket listing failed: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  const report: SupabaseStorageDiagnosticReport = {
    timestamp,
    projectRef: creds.projectRef,
    clipsBucketExistsLive,
    clipsBucketDefinedInMigrations: STORAGE_BUCKET_RLS_CATALOG.some((b) => b.id === "clips"),
    activeClipsStorageBucket: "clips",
    legacyFallbackBucket: "media",
    liveBucketsVisible,
    liveProbeNote,
    migrationBuckets: [...STORAGE_BUCKET_RLS_CATALOG],
    clipsSecurityConstraints: [...RECOMMENDED_CLIPS_BUCKET_CONSTRAINTS],
  };

  if (!options.silent) {
    logger.info("[debug-auth] Supabase Storage & RLS Audit Report:", {
      projectRef: report.projectRef,
      clipsBucketExistsLive: report.clipsBucketExistsLive,
      clipsBucketDefinedInMigrations: report.clipsBucketDefinedInMigrations,
      activeClipsStorageBucket: report.activeClipsStorageBucket,
      legacyFallbackBucket: report.legacyFallbackBucket,
      liveBucketsVisible: report.liveBucketsVisible.map((b) => ({
        id: b.id,
        public: b.public,
        fileSizeLimit: b.fileSizeLimit,
      })),
      liveProbeNote: report.liveProbeNote,
    });
  }

  return report;
}

/**
 * Client-side helper to fetch and log the current Supabase Auth configuration
 * from the browser (checking `/auth/v1/settings` and probing Google OAuth secret
 * presence without ever logging credentials or tokens).
 */
export async function logClientSupabaseAuthConfig(
  options: Omit<DiagnoseAuthOptions, "managementAccessToken" | "serviceRoleKey"> = {},
): Promise<SupabaseAuthDiagnosticReport> {
  const probeRedirectTo =
    options.probeRedirectTo ??
    (typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}/app/login`
      : "https://justping.cv/app/login");

  return diagnoseSupabaseAuthConfig({
    ...options,
    probeRedirectTo,
    silent: false,
  });
}

/**
 * Convenience helper that runs both Auth configuration diagnostics and Storage
 * bucket / RLS diagnostics in one call.
 */
export async function runAuthAndStorageDiagnostics(options: DiagnoseAuthOptions = {}) {
  const [auth, storage] = await Promise.all([
    diagnoseSupabaseAuthConfig(options),
    inspectSupabaseStorageBuckets(options),
  ]);
  return { auth, storage };
}
