// Public canonical site origin & web application base path.
// Override with VITE_SITE_ORIGIN or VITE_APP_BASE_PATH when deploying to another origin or prefix.
export const CANONICAL_HOST = "justping.cv";
export const WWW_REDIRECT_HOST = "www.justping.cv";
const DEFAULT_ORIGIN = `https://${CANONICAL_HOST}`;
export const PUBLIC_WEB_APP_BASE_PATH = "/app";

const ROOT_STATIC_PREFIXES = [
  "/assets/",
  "/badges/",
  "/brand/",
  "/icons/",
  "/.well-known/",
  "/releases/",
];

const ROOT_STATIC_EXACT = new Set([
  "/manifest.webmanifest",
  "/sw.js",
  "/offline.html",
  "/favicon.ico",
  "/robots.txt",
  "/sitemap.xml",
]);

function normalizeOrigin(value: string | undefined): string {
  if (!value) return DEFAULT_ORIGIN;
  try {
    const u = new URL(value);
    return u.protocol === "https:" ? u.origin : DEFAULT_ORIGIN;
  } catch {
    return DEFAULT_ORIGIN;
  }
}

export function normalizeAppBasePath(value: string | undefined): string {
  if (value === undefined || value.trim() === "") return PUBLIC_WEB_APP_BASE_PATH;
  const trimmed = value.trim().replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}` : "/";
}

function splitPathAndSuffix(rawPath: string): { pathname: string; suffix: string } {
  const normalized = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const suffixIdx = normalized.search(/[?#]/);
  if (suffixIdx === -1) {
    return { pathname: normalized, suffix: "" };
  }
  return {
    pathname: normalized.slice(0, suffixIdx) || "/",
    suffix: normalized.slice(suffixIdx),
  };
}

export function isRootStaticPath(pathname: string): boolean {
  if (ROOT_STATIC_EXACT.has(pathname)) return true;
  return ROOT_STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export const SITE_ORIGIN = normalizeOrigin(
  import.meta.env["VITE_SITE_ORIGIN"] as string | undefined,
);

/**
 * Runtime router base path:
 * - Web builds default to `/app` (`https://justping.cv/app`).
 * - Capacitor native mobile builds set `VITE_APP_BASE_PATH="/"` so offline WebViews serve at `/`.
 */
export const APP_BASE_PATH = normalizeAppBasePath(
  import.meta.env["VITE_APP_BASE_PATH"] as string | undefined,
);

export const SITE_NAME = "Ping by DOT";

/**
 * Strips the web application prefix (e.g. `/app`) from a path while preserving query/hash
 * and avoiding partial segment collisions (e.g. `/apple` stays `/apple`).
 */
export function stripAppBasePath(
  rawPath: string,
  basePath: string = PUBLIC_WEB_APP_BASE_PATH,
): string {
  const normalizedBase = normalizeAppBasePath(basePath);
  const { pathname, suffix } = splitPathAndSuffix(rawPath || "/");
  if (normalizedBase === "/") return `${pathname}${suffix}`;

  const lowerPath = pathname.toLowerCase();
  const lowerBase = normalizedBase.toLowerCase();
  if (lowerPath === lowerBase || lowerPath === `${lowerBase}/`) {
    return `/${suffix}`;
  }
  if (lowerPath.startsWith(`${lowerBase}/`)) {
    return `${pathname.slice(normalizedBase.length) || "/"}${suffix}`;
  }
  return `${pathname}${suffix}`;
}

/**
 * Prefixes an internal application route with `basePath` (defaulting to the runtime `APP_BASE_PATH`).
 * Static root assets (`/brand/*`, `/icons/*`, `/assets/*`, `/.well-known/*`, etc.) are never prefixed.
 * Already-prefixed `/app/...` paths are returned idempotently without double-prefixing.
 */
export function appPath(path = "/", basePath: string = APP_BASE_PATH): string {
  const normalizedBase = normalizeAppBasePath(basePath);
  const { pathname, suffix } = splitPathAndSuffix(path || "/");
  if (normalizedBase === "/" || isRootStaticPath(pathname)) {
    return `${pathname}${suffix}`;
  }

  const lowerPath = pathname.toLowerCase();
  const lowerBase = normalizedBase.toLowerCase();
  if (lowerPath === lowerBase || lowerPath.startsWith(`${lowerBase}/`)) {
    return `${pathname}${suffix}`;
  }

  if (pathname === "/") {
    return `${normalizedBase}${suffix}`;
  }
  return `${normalizedBase}${pathname}${suffix}`;
}

/**
 * Builds an absolute URL against the current browser origin (when running over http/https)
 * or `SITE_ORIGIN`, prefixed with the active web app base path.
 */
export function appUrl(path = "/", origin?: string, basePath: string = APP_BASE_PATH): string {
  const resolvedOrigin =
    origin ??
    (typeof window !== "undefined" && /^https?:$/i.test(window.location.protocol)
      ? window.location.origin
      : SITE_ORIGIN);
  return new URL(appPath(path, basePath), resolvedOrigin).href;
}

/**
 * Builds a canonical public URL on `SITE_ORIGIN`.
 * Application routes always resolve under the canonical web prefix (`https://justping.cv/app/...`),
 * even when generated inside the Capacitor native build where runtime `APP_BASE_PATH` is `/`.
 * Static root assets (`/brand/*`, `/icons/*`, `/.well-known/*`, `/sitemap.xml`) stay at root.
 */
export const siteUrl = (path = "/") =>
  new URL(appPath(path, PUBLIC_WEB_APP_BASE_PATH), SITE_ORIGIN).href;

/**
 * Builds a canonical URL on the apex public website (`https://justping.cv/...`) without
 * automatically adding the `/app` prefix.
 */
export const publicWebsiteUrl = (path = "/") => new URL(path || "/", SITE_ORIGIN).href;

/**
 * Builds safe TanStack Router navigation options for an internal path that may include
 * query parameters (`?section=hubs`) or hash fragments (`#replies-title`).
 * Uses `{ to }` for plain paths and `{ href }` when query/hash is present so TanStack Router
 * parses search params & hashes natively without URL-encoding `?` into the pathname.
 */
export function buildInternalNavigateOptions(
  path: string,
  options?: { replace?: boolean },
): { to?: string; href?: string; replace?: boolean } {
  const internal = stripAppBasePath(path.startsWith("/") ? path : `/${path}`);
  if (internal.includes("?") || internal.includes("#")) {
    return {
      href: appPath(internal),
      ...(options?.replace !== undefined ? { replace: options.replace } : {}),
    };
  }
  return {
    to: internal,
    ...(options?.replace !== undefined ? { replace: options.replace } : {}),
  };
}

// Local, first-party Ping by DOT brand asset used in structured data and social previews.
export const OFFICIAL_LOGO_URL: string | null = siteUrl("/brand/ping-logo.svg");

export function siteJsonLd() {
  const organization: Record<string, unknown> = {
    "@type": "Organization",
    "@id": `${SITE_ORIGIN}/#organization`,
    name: SITE_NAME,
    url: publicWebsiteUrl("/"),
  };
  if (OFFICIAL_LOGO_URL) organization["logo"] = OFFICIAL_LOGO_URL;
  return {
    "@context": "https://schema.org",
    "@graph": [
      organization,
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}/#website`,
        name: SITE_NAME,
        url: publicWebsiteUrl("/"),
        description: "Build in public. Share your story.",
        publisher: { "@id": `${SITE_ORIGIN}/#organization` },
      },
    ],
  };
}

/** Per-page title/description/canonical/OG/X tags for an indexable public page. */
export function pageHead(o: {
  title: string;
  description: string;
  path: string;
  type?: string;
  card?: "summary" | "summary_large_image";
}) {
  const url = siteUrl(o.path);
  return {
    meta: [
      { title: o.title },
      { name: "description", content: o.description },
      { property: "og:title", content: o.title },
      { property: "og:description", content: o.description },
      { property: "og:type", content: o.type ?? "website" },
      { property: "og:url", content: url },
      { name: "twitter:card", content: o.card ?? "summary" },
      { name: "twitter:title", content: o.title },
      { name: "twitter:description", content: o.description },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}

export const NOINDEX = { name: "robots", content: "noindex, nofollow" } as const;
