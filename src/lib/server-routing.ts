import {
  APP_BASE_PATH,
  CANONICAL_HOST,
  WWW_REDIRECT_HOST,
  isRootStaticPath,
  normalizeAppBasePath,
} from "./site";

const LEGACY_APP_EXACT_PATHS = new Set([
  "/admin",
  "/analytics",
  "/balance",
  "/boosts",
  "/business",
  "/businesses",
  "/chats",
  "/clips",
  "/create",
  "/developers",
  "/download",
  "/explore",
  "/forgot-password",
  "/griot",
  "/hubs",
  "/inbox",
  "/learn",
  "/live",
  "/login",
  "/media",
  "/messages",
  "/onboarding",
  "/privacy",
  "/profile",
  "/reset-password",
  "/settings",
  "/share-target",
  "/signals",
  "/signup",
  "/spotlight",
  "/terms",
  "/upgrades",
  "/welcome",
]);

const LEGACY_APP_PREFIXES = [
  "/@",
  "/b/",
  "/chats/",
  "/clips/",
  "/edit/",
  "/explore/",
  "/hubs/",
  "/inbox/",
  "/live/",
  "/messages/",
  "/oauth/",
  "/p/",
  "/signals/",
  "/spotlight/",
  "/tag/",
];

const INTERNAL_REWRITE_PREFIXES = ["/api/", "/_serverFn/"];
const INTERNAL_REWRITE_EXACT = new Set(["/api", "/sitemap.xml"]);

function classifyOAuthCallbackQuery(search: string): "login" | "reset-password" | null {
  if (!search || search === "?") return null;
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const type = (params.get("type") ?? "").trim().toLowerCase();
  if (params.get("code")?.trim() || params.get("token_hash")?.trim()) {
    return type === "recovery" ? "reset-password" : "login";
  }
  if (params.get("error_description")?.trim()) {
    return type === "recovery" ? "reset-password" : "login";
  }
  const err = params.get("error")?.trim();
  if (
    err &&
    (params.has("error_code") ||
      params.has("state") ||
      /access_denied|server_error|invalid_request|temporarily_unavailable/i.test(err))
  ) {
    return type === "recovery" ? "reset-password" : "login";
  }
  return null;
}

function isLegacyAppPath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (LEGACY_APP_EXACT_PATHS.has(normalized)) return true;
  return LEGACY_APP_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function shouldInternallyRewriteToBase(pathname: string): boolean {
  if (INTERNAL_REWRITE_EXACT.has(pathname)) return true;
  return INTERNAL_REWRITE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export type ServerRouteAction =
  | { type: "pass" }
  | { type: "landing" }
  | { type: "rewrite"; targetPathname: string }
  | { type: "redirect"; location: string; status: 302 | 308 };

function normalizeHostHeader(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  const firstHost = rawHost.split(",")[0]?.trim() ?? "";
  if (!firstHost) return "";
  // Strip optional :port (IPv4 / hostname) and trailing dot
  return firstHost.replace(/:\d+$/, "").replace(/\.$/, "").toLowerCase();
}

/**
 * Permanently redirects `www.justping.cv` to the canonical apex domain `https://justping.cv`,
 * preserving the requested pathname and query parameters. Never redirects apex `justping.cv` to `www`.
 */
export function classifyHostRedirect(
  hostHeader: string | null | undefined,
  pathname: string,
  search: string,
): { type: "redirect"; location: string; status: 308 } | null {
  const normalizedHost = normalizeHostHeader(hostHeader);
  if (normalizedHost !== WWW_REDIRECT_HOST) {
    return null;
  }
  const normalizedPath = pathname && pathname.startsWith("/") ? pathname : `/${pathname || ""}`;
  return {
    type: "redirect",
    location: `https://${CANONICAL_HOST}${normalizedPath}${search || ""}`,
    status: 308,
  };
}

/**
 * Pure request routing resolver for serving Ping's two-experience domain architecture:
 * - `www.justping.cv/*` -> permanent HTTP 308 redirect to `https://justping.cv/*` (preserving path & query)
 * - `/` (apex public website) -> HTTP 200 public marketing & download website (never auto-redirects to `/app`,
 *   except when carrying Supabase OAuth/recovery callback params `?code=` / `?token_hash=` / `?error_description=`)
 * - `/app` -> HTTP 200 directly (rewriting internally to `/app/` for TanStack Start SSR)
 * - `/app/*` -> direct pass-through to TanStack Start (`/app/login`, `/app/signup`, `/app/explore`, `/app/chats`,
 *   `/app/profile`, `/app/settings`, `/app/p/*`, `/app/@*`, etc.)
 * - Static root assets (`/.well-known/*`, `/assets/*`, `/brand/*`, etc.) -> direct pass-through
 * - `/api/*`, `/_serverFn/*`, `/sitemap.xml` -> zero-redirect internal rewrites to `/app/...`
 * - Legacy unprefixed app & share routes (`/p/*`, `/@*`, `/inbox`, `/login`, `/explore`, `/chats`, `/profile`, etc.)
 *   -> clean 302 compatibility redirects to `/app/...`, preserving query strings.
 */
export function classifyServerRequest(
  pathname: string,
  search: string,
  method: string,
  basePath: string = APP_BASE_PATH,
  hostHeader?: string | null,
  options?: { enforceApexHostRedirect?: boolean },
): ServerRouteAction {
  const normalizedBase = normalizeAppBasePath(basePath);
  if (normalizedBase === "/") {
    return { type: "pass" };
  }

  // Optional app-level `www.justping.cv` -> `https://justping.cv` 308 redirect.
  // Disabled by default because Vercel Domains handles canonical host redirects at the edge;
  // keeping it opt-in prevents an infinite 308 loop during cutover if Vercel still redirects
  // apex `justping.cv` -> `www.justping.cv` before the domain setting is flipped.
  if (options?.enforceApexHostRedirect) {
    const hostRedirect = classifyHostRedirect(hostHeader, pathname, search);
    if (hostRedirect) {
      return hostRedirect;
    }
  }

  // Never intercept or redirect static root files or App Links metadata
  if (isRootStaticPath(pathname) && pathname !== "/sitemap.xml") {
    return { type: "pass" };
  }

  const lowerPath = pathname.toLowerCase();
  const lowerBase = normalizedBase.toLowerCase();
  const upperMethod = method.toUpperCase();

  // If Supabase Auth falls back to the origin root `/` or app root `/app` with PKCE `?code=`,
  // OTP `?token_hash=`, or OAuth error parameters, forward directly to `/app/login` (or `/app/reset-password`
  // for recovery) preserving the query string so code exchange succeeds.
  const oauthCallbackTarget =
    (upperMethod === "GET" || upperMethod === "HEAD") &&
    (lowerPath === "/" || lowerPath === lowerBase || lowerPath === `${lowerBase}/`)
      ? classifyOAuthCallbackQuery(search)
      : null;
  if (oauthCallbackTarget) {
    return {
      type: "redirect",
      location: `${normalizedBase}/${oauthCallbackTarget}${search}`,
      status: 302,
    };
  }

  // Public marketing & download website at `/` (never auto-redirects into `/app`).
  if ((upperMethod === "GET" || upperMethod === "HEAD") && pathname === "/") {
    return { type: "landing" };
  }

  // Exact `/app` (without trailing slash): rewrite internally to `/app/` so TanStack Start
  // serves HTTP 200 directly instead of issuing a 307 canonical redirect.
  if (lowerPath === lowerBase) {
    return { type: "rewrite", targetPathname: `${normalizedBase}/` };
  }

  // Already scoped under `/app/...`: hand directly to TanStack Start.
  if (lowerPath.startsWith(`${lowerBase}/`)) {
    return { type: "pass" };
  }

  // API endpoints, server functions, and sitemap.xml called at root: rewrite internally
  // without redirecting so POST webhooks (Paystack), API calls, and crawlers keep working.
  if (shouldInternallyRewriteToBase(pathname)) {
    return { type: "rewrite", targetPathname: `${normalizedBase}${pathname}` };
  }

  // Compatibility 302 redirects for legacy unprefixed app routes & share links into `/app`.
  if ((upperMethod === "GET" || upperMethod === "HEAD") && isLegacyAppPath(pathname)) {
    const targetPath = `${normalizedBase}${pathname.replace(/\/+$/, "")}`;
    return {
      type: "redirect",
      location: `${targetPath}${search}`,
      status: 302,
    };
  }

  return { type: "pass" };
}

export function rewriteRequestPathname(request: Request, targetPathname: string): Request {
  const nextUrl = new URL(request.url);
  nextUrl.pathname = targetPathname;
  return new Request(nextUrl, request);
}
