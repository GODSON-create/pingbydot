import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  APP_BASE_PATH,
  CANONICAL_HOST,
  PUBLIC_WEB_APP_BASE_PATH,
  SITE_ORIGIN,
  WWW_REDIRECT_HOST,
  appPath,
  appUrl,
  buildInternalNavigateOptions,
  isRootStaticPath,
  normalizeAppBasePath,
  publicWebsiteUrl,
  siteUrl,
  stripAppBasePath,
} from "@/lib/site";
import { authDestination, buildAuthRedirectUri, buildSignupConfirmationRedirect } from "@/lib/auth-return";
import {
  getAuthRedirectUri,
  getSignupConfirmationRedirectUri,
  normalizeDeepLinkPath,
} from "@/lib/native";
import { renderPublicLandingPage } from "@/lib/public-landing";
import { classifyHostRedirect, classifyServerRequest } from "@/lib/server-routing";
import serverHandler from "@/server";

const VERIFIED_UPLOAD_SHA256 =
  "30:0E:9C:6A:38:F6:A8:83:B0:95:71:A5:2F:5E:D3:65:F3:50:AB:55:68:B6:AA:14:B7:7B:84:5F:E8:19:B5:E5";

describe("Phase 2 & 3 — /app Base Path Routing, Auth Callbacks & Canonical Android App Links", () => {
  describe("Canonical origin and /app path helpers", () => {
    it("defaults SITE_ORIGIN to https://justping.cv and APP_BASE_PATH to /app", () => {
      expect(CANONICAL_HOST).toBe("justping.cv");
      expect(WWW_REDIRECT_HOST).toBe("www.justping.cv");
      expect(SITE_ORIGIN).toBe("https://justping.cv");
      expect(PUBLIC_WEB_APP_BASE_PATH).toBe("/app");
      expect(APP_BASE_PATH).toBe("/app");
      expect(publicWebsiteUrl("/")).toBe("https://justping.cv/");
      expect(normalizeAppBasePath(undefined)).toBe("/app");
      expect(normalizeAppBasePath("/")).toBe("/");
      expect(normalizeAppBasePath("app/")).toBe("/app");
    });

    it("prefixes app routes cleanly while keeping static root assets unprefixed", () => {
      expect(appPath("/")).toBe("/app");
      expect(appPath("/inbox")).toBe("/app/inbox");
      expect(appPath("/chats")).toBe("/app/chats");
      expect(appPath("/profile")).toBe("/app/profile");
      expect(appPath("/inbox?section=hubs")).toBe("/app/inbox?section=hubs");
      expect(appPath("/app/inbox")).toBe("/app/inbox");
      expect(appPath("/app")).toBe("/app");
      expect(appPath("/login", "/")).toBe("/login");

      expect(isRootStaticPath("/.well-known/assetlinks.json")).toBe(true);
      expect(isRootStaticPath("/brand/ping-logo.svg")).toBe(true);
      expect(isRootStaticPath("/icons/icon-192.png")).toBe(true);
      expect(isRootStaticPath("/assets/app.js")).toBe(true);
      expect(isRootStaticPath("/manifest.webmanifest")).toBe(true);
      expect(isRootStaticPath("/sw.js")).toBe(true);
      expect(isRootStaticPath("/inbox")).toBe(false);

      expect(appPath("/brand/ping-logo.svg")).toBe("/brand/ping-logo.svg");
      expect(appPath("/.well-known/assetlinks.json")).toBe("/.well-known/assetlinks.json");

      expect(siteUrl("/")).toBe("https://justping.cv/app");
      expect(siteUrl("/inbox?section=hubs")).toBe("https://justping.cv/app/inbox?section=hubs");
      expect(siteUrl("/p/abc123")).toBe("https://justping.cv/app/p/abc123");
      expect(siteUrl("/brand/ping-logo.svg")).toBe("https://justping.cv/brand/ping-logo.svg");
      expect(appUrl("/reset-password", "https://justping.cv")).toBe(
        "https://justping.cv/app/reset-password",
      );
    });

    it("strips /app safely without corrupting similarly prefixed segments", () => {
      expect(stripAppBasePath("/app")).toBe("/");
      expect(stripAppBasePath("/app/")).toBe("/");
      expect(stripAppBasePath("/app?tab=trending")).toBe("/?tab=trending");
      expect(stripAppBasePath("/app/inbox?section=hubs#top")).toBe("/inbox?section=hubs#top");
      expect(stripAppBasePath("/app/login?code=123")).toBe("/login?code=123");
      expect(stripAppBasePath("/apple")).toBe("/apple");
      expect(stripAppBasePath("/inbox")).toBe("/inbox");
    });

    it("preserves query parameters and hashes in TanStack Router navigation options", () => {
      expect(buildInternalNavigateOptions("/hubs", { replace: true })).toEqual({
        to: "/hubs",
        replace: true,
      });
      expect(buildInternalNavigateOptions("/app/hubs", { replace: true })).toEqual({
        to: "/hubs",
        replace: true,
      });
      expect(buildInternalNavigateOptions("/inbox?section=hubs", { replace: true })).toEqual({
        href: "/app/inbox?section=hubs",
        replace: true,
      });
      expect(buildInternalNavigateOptions("/app/p/123?ref=wa#replies-title")).toEqual({
        href: "/app/p/123?ref=wa#replies-title",
      });
    });
  });

  describe("Auth callbacks and deep link normalization under /app", () => {
    it("normalizes /app prefixes inside authDestination and blocks auth redirect loops", () => {
      expect(authDestination("/app/inbox?section=hubs")).toBe("/inbox?section=hubs");
      expect(authDestination("/app")).toBe("/");
      expect(authDestination("/app/login")).toBe("/explore");
      expect(authDestination("/app/signup")).toBe("/explore");
      expect(authDestination("https://evil.example/phish")).toBe("/explore");
      expect(authDestination("//evil.example")).toBe("/explore");
    });

    it("generates /app-prefixed web OAuth and signup confirmation redirect URIs", () => {
      expect(buildAuthRedirectUri("/inbox?section=hubs", "https://justping.cv/app")).toBe(
        "https://justping.cv/app/login?next=%2Finbox%3Fsection%3Dhubs",
      );
      expect(buildSignupConfirmationRedirect("/hubs", "https://justping.cv/app")).toBe(
        "https://justping.cv/app/login?next=%2Fonboarding%3Fnext%3D%252Fhubs",
      );
      // In jsdom web mode, getAuthRedirectUri / getSignupConfirmationRedirectUri include /app
      expect(getAuthRedirectUri("/inbox?section=hubs")).toContain(
        "/app/login?next=%2Finbox%3Fsection%3Dhubs",
      );
      expect(getSignupConfirmationRedirectUri("/hubs")).toContain(
        "/app/login?next=%2Fonboarding%3Fnext%3D%252Fhubs",
      );
    });

    it("strips /app from HTTPS App Links (apex & www) and custom-scheme links for in-app navigation", () => {
      expect(normalizeDeepLinkPath("https://justping.cv/app")).toBe("/");
      expect(normalizeDeepLinkPath("https://justping.cv/app/")).toBe("/");
      expect(normalizeDeepLinkPath("https://justping.cv/app/inbox?section=hubs#chat")).toBe(
        "/inbox?section=hubs#chat",
      );
      expect(normalizeDeepLinkPath("https://www.justping.cv/app/inbox?section=hubs#chat")).toBe(
        "/inbox?section=hubs#chat",
      );
      expect(normalizeDeepLinkPath("https://justping.cv/app/login?code=pkce_123&next=%2Fexplore")).toBe(
        "/login?code=pkce_123&next=%2Fexplore",
      );
      expect(normalizeDeepLinkPath("pingbydot://login?code=abc&next=%2Finbox%3Fsection%3Dhubs")).toBe(
        "/login?code=abc&next=%2Finbox%3Fsection%3Dhubs",
      );
      expect(normalizeDeepLinkPath("pingbydot://app/inbox?section=signals")).toBe(
        "/inbox?section=signals",
      );
    });
  });

  describe("Server request classification (src/lib/server-routing.ts)", () => {
    it("rewrites exact /app to /app/ internally for direct HTTP 200 without redirect loops", () => {
      expect(classifyServerRequest("/app", "", "GET", "/app")).toEqual({
        type: "rewrite",
        targetPathname: "/app/",
      });
      expect(classifyServerRequest("/app", "?tab=trending", "GET", "/app")).toEqual({
        type: "rewrite",
        targetPathname: "/app/",
      });
      expect(classifyServerRequest("/app/", "", "GET", "/app")).toEqual({ type: "pass" });
      expect(classifyServerRequest("/app/inbox", "?section=hubs", "GET", "/app")).toEqual({
        type: "pass",
      });
      expect(classifyServerRequest("/app/login", "?code=abc", "GET", "/app")).toEqual({
        type: "pass",
      });
    });

    it("never redirects static root assets or /.well-known/assetlinks.json", () => {
      expect(classifyServerRequest("/.well-known/assetlinks.json", "", "GET", "/app")).toEqual({
        type: "pass",
      });
      expect(classifyServerRequest("/assets/index.js", "", "GET", "/app")).toEqual({
        type: "pass",
      });
      expect(classifyServerRequest("/brand/ping-logo.svg", "", "GET", "/app")).toEqual({
        type: "pass",
      });
      expect(classifyServerRequest("/manifest.webmanifest", "", "GET", "/app")).toEqual({
        type: "pass",
      });
      expect(classifyServerRequest("/sw.js", "", "GET", "/app")).toEqual({ type: "pass" });
    });

    it("internally rewrites /api/*, /_serverFn/*, and /sitemap.xml without redirecting webhooks", () => {
      expect(classifyServerRequest("/api/v1/health", "", "GET", "/app")).toEqual({
        type: "rewrite",
        targetPathname: "/app/api/v1/health",
      });
      expect(classifyServerRequest("/api/webhooks/paystack", "", "POST", "/app")).toEqual({
        type: "rewrite",
        targetPathname: "/app/api/webhooks/paystack",
      });
      expect(classifyServerRequest("/sitemap.xml", "", "GET", "/app")).toEqual({
        type: "rewrite",
        targetPathname: "/app/sitemap.xml",
      });
    });

    it("serves the public marketing website at / without auto-redirecting into /app", () => {
      expect(classifyServerRequest("/", "", "GET", "/app", "justping.cv")).toEqual({
        type: "landing",
      });
      expect(classifyServerRequest("/", "?utm_source=launch", "GET", "/app", "justping.cv")).toEqual({
        type: "landing",
      });
      expect(classifyServerRequest("/", "", "HEAD", "/app", "justping.cv")).toEqual({
        type: "landing",
      });
    });

    it("permanently redirects www.justping.cv to https://justping.cv (308) when apex redirect is enforced, and avoids cutover loops by default", () => {
      expect(classifyHostRedirect("justping.cv", "/", "")).toBeNull();
      expect(classifyHostRedirect("localhost:4173", "/", "")).toBeNull();
      expect(classifyHostRedirect("www.justping.cv", "/", "")).toEqual({
        type: "redirect",
        location: "https://justping.cv/",
        status: 308,
      });
      // Default mode avoids a 308 loop while Vercel Domains still points apex -> www prior to cutover
      expect(classifyServerRequest("/", "", "GET", "/app", "www.justping.cv")).toEqual({
        type: "landing",
      });
      expect(
        classifyServerRequest("/app/explore", "?tab=latest&q=dot", "GET", "/app", "www.justping.cv", {
          enforceApexHostRedirect: true,
        }),
      ).toEqual({
        type: "redirect",
        location: "https://justping.cv/app/explore?tab=latest&q=dot",
        status: 308,
      });
      expect(
        classifyServerRequest("/p/ping-123", "?ref=wa", "GET", "/app", "WWW.JUSTPING.CV:443", {
          enforceApexHostRedirect: true,
        }),
      ).toEqual({
        type: "redirect",
        location: "https://justping.cv/p/ping-123?ref=wa",
        status: 308,
      });
    });

    it("redirects legacy unprefixed app and share routes into /app while preserving query strings", () => {
      expect(classifyServerRequest("/inbox", "?section=hubs", "GET", "/app")).toEqual({
        type: "redirect",
        location: "/app/inbox?section=hubs",
        status: 302,
      });
      expect(classifyServerRequest("/chats", "?conversationId=c-1", "GET", "/app")).toEqual({
        type: "redirect",
        location: "/app/chats?conversationId=c-1",
        status: 302,
      });
      expect(classifyServerRequest("/profile", "", "GET", "/app")).toEqual({
        type: "redirect",
        location: "/app/profile",
        status: 302,
      });
      expect(classifyServerRequest("/login", "?code=abc&next=%2Fexplore", "GET", "/app")).toEqual({
        type: "redirect",
        location: "/app/login?code=abc&next=%2Fexplore",
        status: 302,
      });
      expect(classifyServerRequest("/p/123", "?ref=wa", "GET", "/app")).toEqual({
        type: "redirect",
        location: "/app/p/123?ref=wa",
        status: 302,
      });
      expect(classifyServerRequest("/@alice", "", "GET", "/app")).toEqual({
        type: "redirect",
        location: "/app/@alice",
        status: 302,
      });
      // Non-app unknown paths pass through to 404 rather than blind redirecting
      expect(classifyServerRequest("/wp-login.php", "", "GET", "/app")).toEqual({ type: "pass" });
    });

    it("handles HTTP requests in src/server.ts for apex landing, www 308, OAuth callback, and share links", async () => {
      const apexLanding = await serverHandler.fetch(
        new Request("https://justping.cv/", { method: "GET" }),
        {},
        {},
      );
      expect(apexLanding.status).toBe(200);
      expect(apexLanding.headers.get("location")).toBeNull();
      expect(apexLanding.headers.get("content-type")).toContain("text/html");
      const landingHtml = await apexLanding.text();
      expect(landingHtml).toContain('rel="canonical" href="https://justping.cv/"');
      expect(landingHtml).toContain('href="/app"');
      expect(landingHtml).not.toContain('http-equiv="refresh"');

      const apexHead = await serverHandler.fetch(
        new Request("https://justping.cv/", { method: "HEAD" }),
        {},
        {},
      );
      expect(apexHead.status).toBe(200);
      expect(await apexHead.text()).toBe("");

      // Default mode: www serves landing (200) to avoid a 308 loop while Vercel apex -> www is still active
      const wwwRootDefault = await serverHandler.fetch(
        new Request("https://www.justping.cv/", { method: "GET" }),
        {},
        {},
      );
      expect(wwwRootDefault.status).toBe(200);

      // Opt-in app-level enforcement: www permanently redirects (308) to apex preserving path & query
      process.env["PING_ENFORCE_APEX_HOST_REDIRECT"] = "1";
      try {
        const wwwRoot = await serverHandler.fetch(
          new Request("https://www.justping.cv/", { method: "GET" }),
          {},
          {},
        );
        expect(wwwRoot.status).toBe(308);
        expect(wwwRoot.headers.get("location")).toBe("https://justping.cv/");

        const wwwDeepLink = await serverHandler.fetch(
          new Request("https://www.justping.cv/app/explore?tab=latest", { method: "GET" }),
          {},
          {},
        );
        expect(wwwDeepLink.status).toBe(308);
        expect(wwwDeepLink.headers.get("location")).toBe(
          "https://justping.cv/app/explore?tab=latest",
        );
      } finally {
        delete process.env["PING_ENFORCE_APEX_HOST_REDIRECT"];
      }

      const oauthFallback = await serverHandler.fetch(
        new Request("https://justping.cv/?code=pkce_test&next=%2Fprofile", { method: "GET" }),
        {},
        {},
      );
      expect(oauthFallback.status).toBe(302);
      expect(oauthFallback.headers.get("location")).toBe("/app/login?code=pkce_test&next=%2Fprofile");

      const legacyShare = await serverHandler.fetch(
        new Request("https://justping.cv/p/ping-42?ref=share", { method: "GET" }),
        {},
        {},
      );
      expect(legacyShare.status).toBe(302);
      expect(legacyShare.headers.get("location")).toBe("/app/p/ping-42?ref=share");
    });

    it("renders honest download CTAs matching the verified release manifest without fake store links", () => {
      const earlyAccess = JSON.parse(
        readFileSync(resolve(process.cwd(), "public/releases/early-access-manifest.json"), "utf8"),
      ) as {
        android: { downloadUrl: string; sha256: string };
        ios: { testFlightUrl: string | null };
      };
      const html = renderPublicLandingPage();
      expect(html).toContain(earlyAccess.android.downloadUrl);
      expect(html).toContain(earlyAccess.android.sha256);
      expect(html).toContain("Download Ping for Android");
      expect(html).toContain("Install Ping on iOS");
      expect(html).toContain("Launch Ping Web App");
      expect(html).toContain("App Store Not Yet Published");
      expect(html).not.toContain("apps.apple.com");
      expect(html).not.toContain("play.google.com");
      expect(html).toContain('href="/app"');
      expect(html).toContain('href="/app/login"');
      expect(html).toContain('href="/app/signup"');
      expect(html).toContain('href="/app/explore"');
      expect(html).toContain('href="/app/chats"');
      expect(html).toContain('href="/app/profile"');
      expect(html).toContain('href="/app/settings"');
      expect(html).toContain('href="/app/download"');
    });

    it("forwards OAuth callback query params landing on / or /app to /app/login", () => {
      expect(classifyServerRequest("/", "?code=pkce_123&next=%2Finbox", "GET", "/app")).toEqual({
        type: "redirect",
        location: "/app/login?code=pkce_123&next=%2Finbox",
        status: 302,
      });
      expect(classifyServerRequest("/app", "?code=pkce_456", "GET", "/app")).toEqual({
        type: "redirect",
        location: "/app/login?code=pkce_456",
        status: 302,
      });
      expect(
        classifyServerRequest(
          "/app/",
          "?error=access_denied&error_description=User+cancelled",
          "GET",
          "/app",
        ),
      ).toEqual({
        type: "redirect",
        location: "/app/login?error=access_denied&error_description=User+cancelled",
        status: 302,
      });
    });

    it("is a complete pass-through when basePath is / (mobile SPA builds)", () => {
      expect(classifyServerRequest("/", "", "GET", "/")).toEqual({ type: "pass" });
      expect(classifyServerRequest("/inbox", "", "GET", "/")).toEqual({ type: "pass" });
    });
  });

  describe("Canonical Android App Links & Digital Asset Links integrity", () => {
    it("declares only canonical apex justping.cv scoped to /app in autoVerify and preserves custom OAuth scheme", () => {
      const manifestXml = readFileSync(
        resolve(process.cwd(), "android/app/src/main/AndroidManifest.xml"),
        "utf8",
      );

      // Extract the autoVerify intent-filter block
      const autoVerifyMatch = manifestXml.match(
        /<intent-filter\s+android:autoVerify="true">([\s\S]*?)<\/intent-filter>/,
      );
      expect(autoVerifyMatch).not.toBeNull();
      const autoVerifyBlock = autoVerifyMatch![1]!;

      expect(autoVerifyBlock).toContain('android:scheme="https"');
      expect(autoVerifyBlock).toContain('android:host="justping.cv"');
      expect(autoVerifyBlock).toContain('android:path="/app"');
      expect(autoVerifyBlock).toContain('android:pathPrefix="/app/"');
      expect(autoVerifyBlock).not.toContain('android:host="www.justping.cv"');
      expect(autoVerifyBlock).not.toContain('android:host="pingbydot.lovable.app"');

      // Custom OAuth URL scheme remains intact
      expect(manifestXml).toContain('android:scheme="@string/custom_url_scheme"');
    });

    it("keeps public/.well-known/assetlinks.json valid with app.lovable.pingbydot and verified upload SHA-256", () => {
      const raw = readFileSync(resolve(process.cwd(), "public/.well-known/assetlinks.json"), "utf8");
      const parsed = JSON.parse(raw) as Array<{
        relation: string[];
        target: {
          namespace: string;
          package_name: string;
          sha256_cert_fingerprints: string[];
        };
      }>;

      expect(Array.isArray(parsed)).toBe(true);
      expect(parsed.length).toBeGreaterThanOrEqual(1);
      expect(parsed[0]!.relation).toContain("delegate_permission/common.handle_all_urls");
      expect(parsed[0]!.target.namespace).toBe("android_app");
      expect(parsed[0]!.target.package_name).toBe("app.lovable.pingbydot");
      expect(parsed[0]!.target.sha256_cert_fingerprints).toContain(VERIFIED_UPLOAD_SHA256);
    });

    it("configures manifest.webmanifest and sw.js for /app navigation and private route hygiene", () => {
      const manifest = JSON.parse(
        readFileSync(resolve(process.cwd(), "public/manifest.webmanifest"), "utf8"),
      ) as {
        id: string;
        start_url: string;
        shortcuts: Array<{ url: string }>;
        share_target: { action: string };
      };
      expect(manifest.id).toBe("/app");
      expect(manifest.start_url).toBe("/app?source=pwa");
      expect(manifest.share_target.action).toBe("/app/share-target");
      for (const shortcut of manifest.shortcuts) {
        expect(shortcut.url.startsWith("/app/")).toBe(true);
      }

      const sw = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
      expect(sw).toContain('"/app/inbox"');
      expect(sw).toContain('"/app/chats"');
      expect(sw).toContain('"/app/messages"');
      expect(sw).toContain('"/app/api/"');
      expect(sw).toContain('"/app/admin"');
    });
  });
});
