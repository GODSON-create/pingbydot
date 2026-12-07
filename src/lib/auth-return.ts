import { sanitizeErrorMessage } from "./error-diagnostics";
import {
  isSupabaseMissingOAuthSecretError,
  SUPABASE_GOOGLE_OAUTH_SETUP_GUIDANCE,
} from "./google-oauth-helpers";
import { stripAppBasePath } from "./site";

export interface AuthCallbackParams {
  code: string | null;
  tokenHash: string | null;
  type: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  error: string | null;
  errorCode: string | null;
}

export function authDestination(value: unknown): string {
  if (typeof value !== "string") return "/explore";
  const trimmed = value.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    // eslint-disable-next-line no-control-regex
    /[\x00-\x1f\x7f]/.test(trimmed)
  ) {
    return "/explore";
  }
  const normalized = stripAppBasePath(trimmed);
  // Re-validate AFTER stripping `/app` to block `/app//evil.com` open-redirect bypasses
  if (
    !normalized.startsWith("/") ||
    normalized.startsWith("//") ||
    normalized.includes("\\") ||
    /^\/[a-z][a-z0-9+.-]*:/i.test(normalized)
  ) {
    return "/explore";
  }
  const pathOnly = normalized.split(/[?#]/)[0] || "/";
  if (
    pathOnly === "/login" ||
    pathOnly === "/signup" ||
    pathOnly === "/welcome" ||
    pathOnly === "/forgot-password" ||
    pathOnly === "/reset-password"
  ) {
    return "/explore";
  }
  return normalized;
}

/**
 * Unwraps `/onboarding?next=...` back to the underlying destination so returning users
 * or chained confirmation links never bounce twice through onboarding.
 */
export function unwrapOnboardingDestination(destination: string): string {
  const safe = authDestination(destination || "/");
  const pathOnly = safe.split(/[?#]/)[0] || "/";
  if (pathOnly !== "/onboarding") return safe;
  const queryStart = safe.indexOf("?");
  if (queryStart === -1) return "/";
  const innerNext = new URLSearchParams(safe.slice(queryStart + 1)).get("next");
  return innerNext ? authDestination(innerNext) : "/";
}

function joinRedirectBase(origin: string, path: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  if (cleanOrigin.endsWith(":")) {
    return `${cleanOrigin}//${path.replace(/^\/+/, "")}`;
  }
  return `${cleanOrigin}/${path.replace(/^\/+/, "")}`;
}

export function buildAuthRedirectUri(nextPath: string, origin: string): string {
  const safeNext = nextPath && nextPath.trim() ? authDestination(nextPath) : "/";
  return `${joinRedirectBase(origin, "login")}?next=${encodeURIComponent(safeNext)}`;
}

export function buildSignupConfirmationRedirect(nextPath: string, origin: string): string {
  const safeNext = nextPath && nextPath.trim() ? authDestination(nextPath) : "/";
  const onboardingTarget =
    safeNext && safeNext !== "/"
      ? `/onboarding?next=${encodeURIComponent(safeNext)}`
      : "/onboarding";
  return `${joinRedirectBase(origin, "login")}?next=${encodeURIComponent(onboardingTarget)}`;
}

export function buildPasswordResetRedirect(origin: string): string {
  return joinRedirectBase(origin, "reset-password");
}

export function extractAuthCallbackParams(searchStr: string, hashStr: string): AuthCallbackParams {
  const searchParams = new URLSearchParams(searchStr.replace(/^\?/, ""));
  const hashParams = new URLSearchParams(hashStr.replace(/^#/, ""));
  return {
    code: searchParams.get("code"),
    tokenHash: searchParams.get("token_hash"),
    type: searchParams.get("type") || hashParams.get("type"),
    accessToken: hashParams.get("access_token"),
    refreshToken: hashParams.get("refresh_token"),
    error:
      hashParams.get("error_description") ||
      hashParams.get("error") ||
      searchParams.get("error_description") ||
      searchParams.get("error"),
    errorCode: hashParams.get("error_code") || searchParams.get("error_code"),
  };
}

/**
 * Formats OAuth / PKCE / email-link callback errors into clear, actionable messages.
 */
export function formatAuthCallbackError(
  rawError: unknown,
  errorCode?: string | null,
): string {
  const raw = rawError instanceof Error ? rawError.message : String(rawError ?? "");
  const combined = `${errorCode ?? ""} ${raw}`.toLowerCase();

  if (
    combined.includes("access_denied") ||
    combined.includes("cancelled") ||
    combined.includes("canceled")
  ) {
    return "Google sign-in was cancelled. You can try again or sign in with email.";
  }
  if (isSupabaseMissingOAuthSecretError(raw)) {
    return SUPABASE_GOOGLE_OAUTH_SETUP_GUIDANCE;
  }
  if (
    combined.includes("code verifier") ||
    combined.includes("invalid_grant") ||
    combined.includes("otp_expired") ||
    combined.includes("expired") ||
    combined.includes("flow_state_not_found") ||
    combined.includes("flow_state_expired")
  ) {
    return "Your sign-in link or authorization code expired. Please sign in again.";
  }
  if (combined.includes("bad_oauth_state") || combined.includes("invalid_state")) {
    return "Your sign-in session could not be verified. Please start Google sign-in again from this browser.";
  }
  return sanitizeErrorMessage(rawError) || "Sign-in could not be completed. Please try again.";
}

type PkceExchangeResult = { error: { message: string } | null };

const inFlightPkceExchanges = new Map<string, Promise<PkceExchangeResult>>();
const completedPkceCodes = new Set<string>();

/**
 * Deduplicates PKCE `?code=` exchanges across React StrictMode double-mounts
 * and concurrent route effects so single-use authorization codes are exchanged once.
 */
export function exchangePkceCodeOnce(
  code: string,
  exchangeFn: (authCode: string) => Promise<PkceExchangeResult>,
): Promise<PkceExchangeResult> {
  if (completedPkceCodes.has(code)) {
    return Promise.resolve({ error: null });
  }
  const existing = inFlightPkceExchanges.get(code);
  if (existing) {
    return existing;
  }

  const run = Promise.resolve()
    .then(() => exchangeFn(code))
    .then((result) => {
      if (!result?.error) {
        completedPkceCodes.add(code);
      }
      return result;
    })
    .finally(() => {
      inFlightPkceExchanges.delete(code);
    });

  inFlightPkceExchanges.set(code, run);
  return run;
}

export function clearPkceExchangeCacheForTests(): void {
  inFlightPkceExchanges.clear();
  completedPkceCodes.clear();
}
