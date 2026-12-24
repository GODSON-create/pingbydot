import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { renderPublicLandingPage } from "./lib/public-landing";
import { renderFounderPage } from "./lib/founder-page";
import { renderPingProductPage } from "./lib/ping-product-page";
import { classifyServerRequest, rewriteRequestPathname } from "./lib/server-routing";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export function applySecurityHeaders(response: Response, request?: Request): Response {
  const headers = new Headers(response.headers);
  if (!headers.has("X-Content-Type-Options")) {
    headers.set("X-Content-Type-Options", "nosniff");
  }
  if (!headers.has("Referrer-Policy")) {
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  }
  if (!headers.has("Permissions-Policy")) {
    headers.set(
      "Permissions-Policy",
      "geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=()",
    );
  }
  if (!headers.has("X-DNS-Prefetch-Control")) {
    headers.set("X-DNS-Prefetch-Control", "off");
  }
  if (!headers.has("X-Frame-Options")) {
    headers.set("X-Frame-Options", "DENY");
  }
  if (!headers.has("Content-Security-Policy")) {
    headers.set(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "media-src 'self' blob: https:",
        "connect-src 'self' https: wss:",
        "object-src 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
      ].join("; "),
    );
  }
  const forwardedProto = request?.headers.get("x-forwarded-proto") ?? "";
  const isHttps =
    forwardedProto.split(",")[0]?.trim().toLowerCase() === "https" ||
    (request?.url?.startsWith("https://") ?? false);
  if (isHttps && !headers.has("Strict-Transport-Security")) {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);
      const requestHost =
        request.headers.get("x-forwarded-host") || request.headers.get("host") || url.host;
      const enforceApexHostRedirect =
        typeof process !== "undefined" && process.env?.["PING_ENFORCE_APEX_HOST_REDIRECT"] === "1";
      const decision = classifyServerRequest(
        url.pathname,
        url.search,
        request.method,
        undefined,
        requestHost,
        { enforceApexHostRedirect },
      );
      if (decision.type === "redirect") {
        return applySecurityHeaders(
          new Response(null, {
            status: decision.status,
            headers: {
              Location: decision.location,
              "Cache-Control": decision.status === 308 ? "public, max-age=3600" : "no-store",
            },
          }),
          request,
        );
      }

      if (decision.type === "landing") {
        const isHead = request.method.toUpperCase() === "HEAD";
        return applySecurityHeaders(
          new Response(isHead ? null : renderPublicLandingPage(), {
            status: 200,
            headers: {
              "content-type": "text/html; charset=utf-8",
              "cache-control": "public, max-age=300, s-maxage=600",
            },
          }),
          request,
        );
      }

      if (url.pathname === "/founder" || url.pathname === "/founder/") {
        const isHead = request.method.toUpperCase() === "HEAD";
        return applySecurityHeaders(
          new Response(isHead ? null : renderFounderPage(), {
            status: 200,
            headers: {
              "content-type": "text/html; charset=utf-8",
              "cache-control": "public, max-age=300, s-maxage=600",
            },
          }),
          request,
        );
      }

      if (url.pathname === "/ping" || url.pathname === "/ping/") {
        const isHead = request.method.toUpperCase() === "HEAD";
        return applySecurityHeaders(
          new Response(isHead ? null : renderPingProductPage(), {
            status: 200,
            headers: {
              "content-type": "text/html; charset=utf-8",
              "cache-control": "public, max-age=300, s-maxage=600",
            },
          }),
          request,
        );
      }

      const forwardedRequest =
        decision.type === "rewrite"
          ? rewriteRequestPathname(request, decision.targetPathname)
          : request;

      const handler = await getServerEntry();
      const response = await handler.fetch(forwardedRequest, env, ctx);
      return applySecurityHeaders(await normalizeCatastrophicSsrResponse(response), request);
    } catch (error) {
      console.error(error);
      return applySecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
        request,
      );
    }
  },
};
