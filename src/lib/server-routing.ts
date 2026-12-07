import { APP_BASE_PATH, isRootStaticPath, normalizeAppBasePath } from "./site";

const LEGACY_APP_EXACT_PATHS = new Set([
  "/",
  "/admin",
  "/analytics",
  "/balance",
  "/boosts",
  "/business",
  "/businesses",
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
  "/login",
  "/media",
  "/messages",
  "/onboarding",
  "/privacy",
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
  "/clips/",
  "/edit/",
  "/explore/",
  "/hubs/",
  "/inbox/",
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
  | { type: "rewrite"; targetPathname: string }
  | { type: "redirect"; location: string; status: 302 };

/**
 * Pure request routing resolver for serving Ping under `/app` while preserving:
 * - HTTP 200 directly on exact `/app` (rewriting internally to `/app/` for TanStack Start SSR)
 * - Direct pass-through on `/app/*` and static root assets (`/.well-known/*`, `/assets/*`, etc.)
 * - Zero-redirect internal rewrites for `/api/*`, `/_serverFn/*`, and `/sitemap.xml` (so webhooks,
 *   OpenAPI clients, social cards, and crawlers never break on redirects)
 * - Clean 302 redirects from `/` and legacy unprefixed app routes (`/inbox`, `/login`, `/p/*`, etc.)
 *   to `/app/...`, preserving query strings without redirect loops.
 */
export function classifyServerRequest(
  pathname: string,
  search: string,
  method: string,
  basePath: string = APP_BASE_PATH,
): ServerRouteAction {
  const normalizedBase = normalizeAppBasePath(basePath);
  if (normalizedBase === "/") {
    return { type: "pass" };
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

  // Exact `/app` (without trailing slash): rewrite internally to `/app/` so TanStack Start
  // serves HTTP 200 directly instead of issuing a 307 canonical redirect.
  if (lowerPath === lowerBase) {
    return { type: "rewrite", targetPathname: `${normalizedBase}/` };
  }

  // Already scoped under `/app/...`: if a root static file was requested under the base path
  // (e.g. `/app/manifest.webmanifest`, `/app/sw.js`, `/app/releases/...`, `/app/icons/...`),
  // redirect cleanly to the canonical root static path so it never returns 404.
  if (lowerPath.startsWith(`${lowerBase}/`)) {
    const stripped = pathname.slice(normalizedBase.length) || "/";
    if (
      (upperMethod === "GET" || upperMethod === "HEAD") &&
      isRootStaticPath(stripped) &&
      stripped !== "/sitemap.xml"
    ) {
      return {
        type: "redirect",
        location: `${stripped}${search}`,
        status: 302,
      };
    }
    return { type: "pass" };
  }

  // API endpoints, server functions, and sitemap.xml called at root: rewrite internally
  // without redirecting so POST webhooks (Paystack), API calls, and crawlers keep working.
  if (shouldInternallyRewriteToBase(pathname)) {
    return { type: "rewrite", targetPathname: `${normalizedBase}${pathname}` };
  }

  // Redirect GET/HEAD requests on `/` and legacy unprefixed app routes cleanly into `/app`.
  if ((upperMethod === "GET" || upperMethod === "HEAD") && isLegacyAppPath(pathname)) {
    const targetPath =
      pathname === "/" ? normalizedBase : `${normalizedBase}${pathname.replace(/\/+$/, "")}`;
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
